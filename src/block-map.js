import { ECUADOR } from "./country-data.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/**
 * Fullscreen canvas map overlay — opens when clicking a ledger block.
 * Ecuador as fixed country, transactions as neon cities with particles,
 * filter panel on the left, status-colored contours, fade animations.
 */
export class BlockMap {
  constructor() {
    this.overlay = document.getElementById("map-overlay");
    this.canvas = document.getElementById("map-canvas");
    this.ctx = this.canvas.getContext("2d");
    this.detailPanel = document.getElementById("map-detail");
    this.detailContent = document.getElementById("map-detail-content");
    this.filterPanel = document.getElementById("map-filters");

    this.isOpen = false;
    this.country = ECUADOR;
    this.cities = [];       // all cities
    this.particles = [];    // ambient particles per city
    this.hoveredCity = null;
    this.selectedCity = null;
    this.blockData = null;
    this.animProgress = 0;
    this.animFrame = null;
    this.time = 0;

    // Filters
    this.filters = {
      types: new Set(),       // empty = show all
      statusSuccess: true,
      statusFail: true,
      amountMin: 0,
      amountMax: Infinity,
      accountSearch: "",
    };
    this.allTypes = [];
    this.cityOpacities = new Map();  // city idx -> target opacity for fade

    this.projection = { offsetX: 0, offsetY: 0, scale: 1 };
    this._bounds = null;

    // Events
    this.canvas.addEventListener("click", this._onClick.bind(this));
    this.canvas.addEventListener("mousemove", this._onHover.bind(this));
    document
      .getElementById("map-back-btn")
      .addEventListener("click", () => this.close());
    document
      .getElementById("map-detail-close")
      .addEventListener("click", () => {
        this.detailPanel.classList.remove("visible");
        this.selectedCity = null;
      });

    window.addEventListener("resize", () => {
      if (this.isOpen) {
        this._resize();
        this._computeProjection();
        this._placeCities();
      }
    });
  }

  open(blockData) {
    this.blockData = blockData;
    this.isOpen = true;
    this.animProgress = 0;
    this.selectedCity = null;
    this.hoveredCity = null;
    this.detailPanel.classList.remove("visible");
    this.overlay.classList.add("visible");

    // Reset filters
    this.filters.types = new Set();
    this.filters.statusSuccess = true;
    this.filters.statusFail = true;
    this.filters.amountMin = 0;
    this.filters.amountMax = Infinity;
    this.filters.accountSearch = "";

    this._resize();
    this._computeProjection();
    this._placeCities();
    this._initParticles();
    this._buildFilters();
    this._startAnimation();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.remove("visible");
    this.detailPanel.classList.remove("visible");
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
      this.animFrame = null;
    }
  }

  // ── Projection ──────────────────────────────────────────

  _resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  _computeProjection() {
    const outline = this.country.outline;
    let minLng = Infinity, maxLng = -Infinity;
    let minLat = Infinity, maxLat = -Infinity;
    for (const [lng, lat] of outline) {
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
    const lngRange = maxLng - minLng || 1;
    const latRange = maxLat - minLat || 1;
    const pad = 0.15;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    // Account for filter panel on the left (~260px)
    const filterW = 260;
    const availW = (cw - filterW) * (1 - 2 * pad);
    const availH = ch * (1 - 2 * pad);
    const scaleX = availW / lngRange;
    const scaleY = availH / latRange;
    this.projection.scale = Math.min(scaleX, scaleY);
    const centerLng = (minLng + maxLng) / 2;
    const centerLat = (minLat + maxLat) / 2;
    this.projection.offsetX = filterW + (cw - filterW) / 2 - centerLng * this.projection.scale;
    this.projection.offsetY = ch / 2 + centerLat * this.projection.scale;
    this._bounds = { minLng, maxLng, minLat, maxLat, lngRange, latRange };
  }

  _project(lng, lat) {
    return {
      x: lng * this.projection.scale + this.projection.offsetX,
      y: -lat * this.projection.scale + this.projection.offsetY,
    };
  }

  _isInsideCountry(lng, lat) {
    const poly = this.country.outline;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)
        inside = !inside;
    }
    return inside;
  }

  // ── Amount normalization ────────────────────────────────

  _extractXrpValue(tx) {
    // Try multiple sources of value
    const r = tx.raw?.transaction || {};
    const meta = tx.raw?.meta || {};

    // 1. delivered_amount (most accurate for Payments)
    if (meta.delivered_amount) {
      const v = this._amountToXrp(meta.delivered_amount);
      if (v > 0) return v;
    }
    // 2. Amount
    if (r.Amount) { const v = this._amountToXrp(r.Amount); if (v > 0) return v; }
    // 3. TakerGets / TakerPays (offers)
    if (r.TakerGets) { const v = this._amountToXrp(r.TakerGets); if (v > 0) return v; }
    if (r.TakerPays) { const v = this._amountToXrp(r.TakerPays); if (v > 0) return v; }
    // 4. LimitAmount (TrustSet)
    if (r.LimitAmount) { const v = this._amountToXrp(r.LimitAmount); if (v > 0) return v; }
    // 5. SendMax
    if (r.SendMax) { const v = this._amountToXrp(r.SendMax); if (v > 0) return v; }
    // 6. Fee as fallback for zero-value txs
    if (r.Fee) return parseInt(r.Fee) / 1_000_000;
    return 0.001;
  }

  _amountToXrp(amount) {
    if (typeof amount === "string") return parseInt(amount) / 1_000_000;
    if (typeof amount === "object" && amount !== null)
      return Math.abs(parseFloat(amount.value) || 0);
    return 0;
  }

  // ── City placement ──────────────────────────────────────

  _placeCities() {
    const txs = this.blockData.transactions || [];
    this.cities = [];
    if (txs.length === 0) return;

    const values = txs.map((tx) => this._extractXrpValue(tx));
    const maxVal = Math.max(...values, 0.01);
    const b = this._bounds;
    const pad = 0.1;
    const lngPad = b.lngRange * pad;
    const latPad = b.latRange * pad;

    const indexed = txs.map((tx, i) => ({ tx, value: values[i], idx: i }));
    indexed.sort((a, b) => b.value - a.value);

    const placed = [];
    const MIN_SIZE = 8;
    const MAX_SIZE = 55;

    // Collect all types
    const typeSet = new Set();

    for (const { tx, value, idx } of indexed) {
      // Log scaling with better spread
      const norm = maxVal > 0.01
        ? Math.pow(Math.log10(1 + value) / Math.log10(1 + maxVal), 0.7)
        : 0;
      const radius = MIN_SIZE + norm * (MAX_SIZE - MIN_SIZE);

      // Place inside country
      let bestX, bestY;
      for (let a = 0; a < 100; a++) {
        const lng = b.minLng + lngPad + Math.random() * (b.lngRange - 2 * lngPad);
        const lat = b.minLat + latPad + Math.random() * (b.latRange - 2 * latPad);
        if (this._isInsideCountry(lng, lat) || a > 85) {
          const p = this._project(lng, lat);
          let ok = true;
          for (const prev of placed) {
            if (Math.hypot(p.x - prev.x, p.y - prev.y) < (radius + prev.r) * 0.65) {
              ok = false;
              break;
            }
          }
          if (ok || a > 92) { bestX = p.x; bestY = p.y; break; }
        }
      }
      if (bestX === undefined) {
        const p = this._project(
          b.minLng + b.lngRange * (0.3 + Math.random() * 0.4),
          b.minLat + b.latRange * (0.3 + Math.random() * 0.4),
        );
        bestX = p.x;
        bestY = p.y;
      }

      const type = tx.type || "Payment";
      const success = tx.success !== false;
      const threeColor = TX_COLORS[type] || DEFAULT_COLOR;
      const hex = "#" + threeColor.getHexString();
      typeSet.add(type);

      this.cities.push({
        x: bestX, y: bestY, radius, tx, color: hex, type, value, idx,
        success, account: tx.account || "", destination: tx.destination || "",
        opacity: 0, targetOpacity: 1,
      });
      placed.push({ x: bestX, y: bestY, r: radius });
    }

    this.allTypes = [...typeSet].sort();
  }

  // ── Particles ───────────────────────────────────────────

  _initParticles() {
    this.particles = [];
    for (const city of this.cities) {
      const count = Math.max(3, Math.floor(city.radius / 4));
      for (let i = 0; i < count; i++) {
        this.particles.push({
          cityIdx: city.idx,
          angle: Math.random() * Math.PI * 2,
          dist: city.radius * (0.6 + Math.random() * 1.2),
          speed: 0.3 + Math.random() * 0.8,
          size: 1 + Math.random() * 2,
          phase: Math.random() * Math.PI * 2,
          color: city.color,
        });
      }
    }
  }

  // ── Filters ─────────────────────────────────────────────

  _buildFilters() {
    const txs = this.blockData.transactions || [];
    const values = txs.map((tx) => this._extractXrpValue(tx));
    const maxVal = Math.max(...values, 1);

    let html = `<div class="mf-title">FILTERS</div>`;

    // Transaction types
    html += `<div class="mf-section"><div class="mf-label">TX TYPE</div>`;
    for (const type of this.allTypes) {
      const threeColor = TX_COLORS[type] || DEFAULT_COLOR;
      const hex = "#" + threeColor.getHexString();
      const count = txs.filter(t => t.type === type).length;
      html += `<label class="mf-check" style="--tc:${hex}">
        <input type="checkbox" data-filter="type" data-value="${type}" checked />
        <span class="mf-dot" style="background:${hex}"></span>
        <span>${type}</span><span class="mf-count">${count}</span>
      </label>`;
    }
    html += `</div>`;

    // Status
    html += `<div class="mf-section"><div class="mf-label">STATUS</div>
      <label class="mf-check" style="--tc:#00ff88">
        <input type="checkbox" data-filter="success" checked />
        <span class="mf-dot" style="background:#00ff88"></span>
        <span>Success</span>
      </label>
      <label class="mf-check" style="--tc:#ff4444">
        <input type="checkbox" data-filter="fail" checked />
        <span class="mf-dot" style="background:#ff4444"></span>
        <span>Failed</span>
      </label>
    </div>`;

    // Amount range
    html += `<div class="mf-section"><div class="mf-label">MIN AMOUNT (XRP)</div>
      <input type="range" id="mf-amount-min" min="0" max="${Math.ceil(maxVal)}" value="0" class="mf-range" />
      <div class="mf-range-val" id="mf-amount-min-val">0 XRP</div>
    </div>`;

    // Account search
    html += `<div class="mf-section"><div class="mf-label">ACCOUNT SEARCH</div>
      <input type="text" id="mf-account" placeholder="r..." class="mf-input" />
    </div>`;

    // Stats
    const successCount = txs.filter(t => t.success !== false).length;
    const failCount = txs.length - successCount;
    html += `<div class="mf-section mf-stats">
      <div class="mf-label">STATS</div>
      <div>Total: <span class="mf-hl">${txs.length}</span></div>
      <div>Success: <span style="color:#00ff88">${successCount}</span></div>
      <div>Failed: <span style="color:#ff4444">${failCount}</span></div>
      <div>Volume: <span class="mf-hl">${this._fmtXrp(values.reduce((a, b) => a + b, 0))}</span></div>
    </div>`;

    this.filterPanel.innerHTML = html;
    this.filterPanel.classList.add("visible");

    // Bind events
    this.filterPanel.querySelectorAll('[data-filter="type"]').forEach(cb => {
      cb.addEventListener("change", () => this._onFilterChange());
    });
    this.filterPanel.querySelectorAll('[data-filter="success"],[data-filter="fail"]').forEach(cb => {
      cb.addEventListener("change", () => this._onFilterChange());
    });
    const rangeEl = document.getElementById("mf-amount-min");
    if (rangeEl) {
      rangeEl.addEventListener("input", () => this._onFilterChange());
    }
    const accountEl = document.getElementById("mf-account");
    if (accountEl) {
      accountEl.addEventListener("input", () => this._onFilterChange());
    }
  }

  _onFilterChange() {
    // Read type checkboxes
    const types = new Set();
    this.filterPanel.querySelectorAll('[data-filter="type"]').forEach(cb => {
      if (cb.checked) types.add(cb.dataset.value);
    });
    this.filters.types = types;

    // Status
    const successCb = this.filterPanel.querySelector('[data-filter="success"]');
    const failCb = this.filterPanel.querySelector('[data-filter="fail"]');
    this.filters.statusSuccess = successCb ? successCb.checked : true;
    this.filters.statusFail = failCb ? failCb.checked : true;

    // Amount
    const rangeEl = document.getElementById("mf-amount-min");
    const rangeVal = document.getElementById("mf-amount-min-val");
    if (rangeEl) {
      this.filters.amountMin = parseFloat(rangeEl.value);
      if (rangeVal) rangeVal.textContent = this._fmtXrp(this.filters.amountMin);
    }

    // Account search
    const accountEl = document.getElementById("mf-account");
    this.filters.accountSearch = accountEl ? accountEl.value.trim().toLowerCase() : "";

    // Update target opacities
    this._applyFilters();
  }

  _applyFilters() {
    for (const city of this.cities) {
      let visible = true;
      // Type filter
      if (this.filters.types.size > 0 && !this.filters.types.has(city.type))
        visible = false;
      // Status filter
      if (city.success && !this.filters.statusSuccess) visible = false;
      if (!city.success && !this.filters.statusFail) visible = false;
      // Amount filter
      if (city.value < this.filters.amountMin) visible = false;
      // Account search
      if (this.filters.accountSearch) {
        const q = this.filters.accountSearch;
        const matchAcc = city.account.toLowerCase().includes(q);
        const matchDst = city.destination.toLowerCase().includes(q);
        if (!matchAcc && !matchDst) visible = false;
      }
      city.targetOpacity = visible ? 1 : 0;
    }
  }

  // ── Animation ────────────────────────────────────────────

  _startAnimation() {
    const startTime = performance.now();
    const loop = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - (this._lastFrame || now)) / 1000);
      this._lastFrame = now;
      this.time = now * 0.001;
      this.animProgress = Math.min(1, (now - startTime) / 1500);

      // Smooth opacity transitions
      for (const city of this.cities) {
        const diff = city.targetOpacity - city.opacity;
        city.opacity += diff * Math.min(1, dt * 5);
      }

      this._render();
      this.animFrame = requestAnimationFrame(loop);
    };
    this._lastFrame = null;
    this.animFrame = requestAnimationFrame(loop);
  }

  // ── Rendering ────────────────────────────────────────────

  _render() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#000a14");
    bg.addColorStop(1, "#001020");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    this._drawGrid(w, h);
    this._drawCountry();

    const cityFrac = this.animProgress > 0.3 ? Math.min(1, (this.animProgress - 0.3) / 0.5) : 0;
    if (cityFrac > 0) {
      this._drawConnections(cityFrac);
      this._drawCities(cityFrac);
      this._drawParticles(cityFrac);
    }

    this._drawTitle(w);

    if (this.hoveredCity && this.hoveredCity !== this.selectedCity && this.hoveredCity.opacity > 0.3) {
      this._drawTooltip(this.hoveredCity);
    }
  }

  _drawGrid(w, h) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(0, 170, 204, 0.025)";
    ctx.lineWidth = 1;
    const sp = 50;
    for (let x = 0; x < w; x += sp) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += sp) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  _drawCountry() {
    const ctx = this.ctx;
    const outline = this.country.outline;
    const drawCount = Math.floor(outline.length * Math.min(1, this.animProgress / 0.35));
    if (drawCount < 2) return;

    const projectPath = (close) => {
      ctx.beginPath();
      let p = this._project(outline[0][0], outline[0][1]);
      ctx.moveTo(p.x, p.y);
      for (let i = 1; i < drawCount; i++) {
        p = this._project(outline[i][0], outline[i][1]);
        ctx.lineTo(p.x, p.y);
      }
      if (close && drawCount >= outline.length) ctx.closePath();
    };

    // Outer glow
    ctx.save();
    ctx.shadowBlur = 30;
    ctx.shadowColor = "rgba(0, 204, 255, 0.4)";
    ctx.strokeStyle = "rgba(0, 204, 255, 0.2)";
    ctx.lineWidth = 4;
    projectPath(true);
    ctx.stroke();
    ctx.restore();

    // Sharp line
    ctx.strokeStyle = "rgba(0, 204, 255, 0.6)";
    ctx.lineWidth = 1.5;
    projectPath(true);
    ctx.stroke();

    // Fill
    if (drawCount >= outline.length) {
      ctx.fillStyle = "rgba(0, 30, 50, 0.2)";
      projectPath(true);
      ctx.fill();
    }
  }

  _drawConnections(frac) {
    const ctx = this.ctx;
    const visible = this.cities.filter(c => c.opacity > 0.15);
    if (visible.length < 2) return;

    // Draw subtle connections between same-account txs
    ctx.save();
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i], b = visible[j];
        if (a.account === b.account && a.account !== "--" && a.account !== "") {
          const o = Math.min(a.opacity, b.opacity) * 0.15 * frac;
          ctx.strokeStyle = `rgba(0, 204, 255, ${o})`;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  _drawCities(frac) {
    const ctx = this.ctx;
    const count = Math.floor(this.cities.length * frac);
    const sorted = [...this.cities].slice(0, count).sort((a, b) => b.radius - a.radius);

    for (const city of sorted) {
      if (city.opacity < 0.01) continue;

      const pulse = 1 + Math.sin(this.time * 2.5 + city.idx * 0.7) * 0.06;
      const r = city.radius * pulse;
      const hovered = this.hoveredCity === city;
      const selected = this.selectedCity === city;
      const op = city.opacity;

      // ─── Outer atmosphere glow (very wide)
      ctx.save();
      ctx.globalAlpha = op * (0.12 + (hovered ? 0.08 : 0));
      const g0 = ctx.createRadialGradient(city.x, city.y, r * 0.3, city.x, city.y, r * 3);
      g0.addColorStop(0, city.color);
      g0.addColorStop(1, "transparent");
      ctx.fillStyle = g0;
      ctx.beginPath();
      ctx.arc(city.x, city.y, r * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // ─── Inner glow
      ctx.save();
      ctx.globalAlpha = op * (0.5 + (hovered ? 0.2 : 0));
      const g1 = ctx.createRadialGradient(city.x, city.y, 0, city.x, city.y, r * 1.2);
      g1.addColorStop(0, "#ffffff");
      g1.addColorStop(0.15, city.color);
      g1.addColorStop(0.6, city.color);
      g1.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(city.x, city.y, r * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // ─── Core bright center
      ctx.save();
      ctx.globalAlpha = op * 0.9;
      const g2 = ctx.createRadialGradient(city.x, city.y, 0, city.x, city.y, r * 0.5);
      g2.addColorStop(0, "#ffffff");
      g2.addColorStop(0.5, city.color);
      g2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(city.x, city.y, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // ─── Status contour ring (green = success, red = fail)
      const statusColor = city.success ? "#00ff88" : "#ff4444";
      ctx.save();
      ctx.globalAlpha = op * 0.7;
      ctx.strokeStyle = statusColor;
      ctx.lineWidth = 2;
      ctx.shadowBlur = 8;
      ctx.shadowColor = statusColor;
      ctx.beginPath();
      ctx.arc(city.x, city.y, r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // ─── Selection ring
      if (selected) {
        ctx.save();
        ctx.globalAlpha = op;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        const dashOffset = this.time * 20;
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        ctx.arc(city.x, city.y, r + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }

  _drawParticles(frac) {
    const ctx = this.ctx;
    for (const p of this.particles) {
      const city = this.cities.find(c => c.idx === p.cityIdx);
      if (!city || city.opacity < 0.1) continue;

      const a = p.angle + this.time * p.speed;
      const d = p.dist + Math.sin(this.time * 1.5 + p.phase) * 3;
      const px = city.x + Math.cos(a) * d;
      const py = city.y + Math.sin(a) * d;
      const twinkle = 0.3 + Math.sin(this.time * 3 + p.phase) * 0.3;

      ctx.save();
      ctx.globalAlpha = city.opacity * twinkle * frac;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 4;
      ctx.shadowColor = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawTitle(w) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0, 204, 255, 0.9)";
    ctx.shadowBlur = 15;
    ctx.shadowColor = "rgba(0, 204, 255, 0.6)";
    const cx = 260 + (w - 260) / 2;
    ctx.fillText("ECUADOR", cx, 45);

    ctx.font = '12px "Courier New", monospace';
    ctx.fillStyle = "rgba(0, 255, 136, 0.8)";
    ctx.shadowColor = "rgba(0, 255, 136, 0.3)";
    const n = this.blockData.transactions?.length || 0;
    const visible = this.cities.filter(c => c.targetOpacity > 0).length;
    ctx.fillText(
      `LEDGER #${this.blockData.ledger_index}  •  ${visible}/${n} TX VISIBLE`,
      cx, 66,
    );
    ctx.restore();

    // Legend at bottom
    this._drawLegend(w);
  }

  _drawLegend(w) {
    const ctx = this.ctx;
    const h = this.canvas.height;
    const visible = this.cities.filter(c => c.opacity > 0.3);
    const types = {};
    for (const c of visible) types[c.type] = c.color;
    const entries = Object.entries(types);
    if (!entries.length) return;

    const cx = 260 + (w - 260) / 2;
    const totalW = entries.length * 100;
    let x = cx - totalW / 2;

    ctx.font = '9px "Courier New", monospace';
    ctx.textAlign = "left";

    for (const [type, color] of entries) {
      ctx.fillStyle = color;
      ctx.shadowBlur = 4;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.arc(x + 4, h - 25, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(200, 220, 230, 0.6)";
      ctx.fillText(type, x + 13, h - 22);
      x += 100;
    }
  }

  _drawTooltip(city) {
    const ctx = this.ctx;
    const amountStr = this._fmtXrp(city.value);
    const statusStr = city.success ? "✓ SUCCESS" : "✗ FAILED";
    const shortHash = (city.tx.hash || "--").substring(0, 16) + "…";
    const shortAcc = (city.account || "--").substring(0, 14) + "…";
    const lines = [city.type, amountStr, statusStr, shortHash, shortAcc];

    ctx.save();
    ctx.font = '11px "Courier New", monospace';
    const maxW = Math.max(...lines.map(l => ctx.measureText(l).width));
    const bw = maxW + 24;
    const bh = lines.length * 17 + 16;
    let tx = city.x + city.radius + 15;
    let ty = city.y - bh / 2;
    if (tx + bw > this.canvas.width - 10) tx = city.x - city.radius - bw - 15;
    if (ty < 10) ty = 10;

    // Background with glow
    ctx.shadowBlur = 15;
    ctx.shadowColor = "rgba(0, 204, 255, 0.3)";
    ctx.fillStyle = "rgba(0, 8, 16, 0.95)";
    ctx.strokeStyle = "rgba(0, 204, 255, 0.5)";
    ctx.lineWidth = 1;
    this._roundRect(ctx, tx, ty, bw, bh, 4);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    let y = ty + 18;
    ctx.fillStyle = city.color;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText(city.type, tx + 12, y); y += 17;
    ctx.font = '11px "Courier New", monospace';
    ctx.fillStyle = "#00ff88";
    ctx.fillText(amountStr, tx + 12, y); y += 17;
    ctx.fillStyle = city.success ? "#00ff88" : "#ff4444";
    ctx.fillText(statusStr, tx + 12, y); y += 17;
    ctx.fillStyle = "rgba(150, 190, 210, 0.6)";
    ctx.fillText(shortHash, tx + 12, y); y += 17;
    ctx.fillText(shortAcc, tx + 12, y);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ── Interaction ──────────────────────────────────────────

  _onClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    for (const city of this.cities) {
      if (city.opacity < 0.3) continue;
      if (Math.hypot(mx - city.x, my - city.y) < city.radius + 8) {
        this.selectedCity = city;
        this._showDetail(city.tx);
        return;
      }
    }
    this.selectedCity = null;
    this.detailPanel.classList.remove("visible");
  }

  _onHover(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    this.hoveredCity = null;
    for (const city of this.cities) {
      if (city.opacity < 0.3) continue;
      if (Math.hypot(mx - city.x, my - city.y) < city.radius + 8) {
        this.hoveredCity = city;
        this.canvas.style.cursor = "pointer";
        return;
      }
    }
    this.canvas.style.cursor = "default";
  }

  // ── Detail panel ─────────────────────────────────────────

  _showDetail(tx) {
    this.detailContent.innerHTML = this._buildDetailHTML(tx);
    this.detailPanel.classList.add("visible");
  }

  _buildDetailHTML(tx) {
    const raw = tx.raw?.transaction || {};
    const meta = tx.raw?.meta || {};
    const type = tx.type || raw.TransactionType || "Unknown";
    const threeColor = TX_COLORS[type] || DEFAULT_COLOR;
    const hex = "#" + threeColor.getHexString();
    const result = meta.TransactionResult || tx.raw?.engine_result || tx.result || "N/A";
    const ok = result === "tesSUCCESS";

    let h = "";

    // ── OVERVIEW
    h += '<div class="ds"><h3>OVERVIEW</h3>';
    h += this._f("Type", `<span style="color:${hex}">${type}</span>`);
    h += this._f("Result", `<span class="${ok ? "tx-ok" : "tx-fail"}">${result}</span>`);
    h += this._f("Hash", `<span class="mono-s">${raw.hash || tx.hash || "--"}</span>`);
    h += this._f("Ledger", tx.raw?.ledger_index ?? "--");
    h += this._f("Validated", tx.raw?.validated ? "YES" : "NO");
    if (tx.raw?.engine_result_message)
      h += this._f("Message", tx.raw.engine_result_message);
    h += "</div>";

    // ── PARTIES
    h += '<div class="ds"><h3>PARTIES</h3>';
    h += this._f("Account", `<span class="mono-s">${raw.Account || tx.account || "--"}</span>`);
    if (raw.Destination)
      h += this._f("Destination", `<span class="mono-s">${raw.Destination}</span>`);
    if (raw.DestinationTag !== undefined) h += this._f("Dest Tag", raw.DestinationTag);
    if (raw.SourceTag !== undefined) h += this._f("Source Tag", raw.SourceTag);
    if (raw.Owner) h += this._f("Owner", `<span class="mono-s">${raw.Owner}</span>`);
    if (raw.Authorize) h += this._f("Authorize", `<span class="mono-s">${raw.Authorize}</span>`);
    h += "</div>";

    // ── VALUES
    h += '<div class="ds"><h3>VALUES</h3>';
    h += this._f("Fee", this._fmtAmt(raw.Fee, true));
    if (raw.Amount !== undefined) h += this._f("Amount", this._fmtAmt(raw.Amount));
    if (meta.delivered_amount !== undefined) h += this._f("Delivered", this._fmtAmt(meta.delivered_amount));
    if (raw.SendMax !== undefined) h += this._f("SendMax", this._fmtAmt(raw.SendMax));
    if (raw.DeliverMin !== undefined) h += this._f("DeliverMin", this._fmtAmt(raw.DeliverMin));
    if (raw.TakerGets !== undefined) h += this._f("TakerGets", this._fmtAmt(raw.TakerGets));
    if (raw.TakerPays !== undefined) h += this._f("TakerPays", this._fmtAmt(raw.TakerPays));
    if (raw.LimitAmount !== undefined) h += this._f("Limit", this._fmtAmt(raw.LimitAmount));
    if (raw.Balance !== undefined) h += this._f("Balance", this._fmtAmt(raw.Balance));
    h += "</div>";

    // ── DETAILS
    h += '<div class="ds"><h3>DETAILS</h3>';
    h += this._f("Sequence", raw.Sequence ?? "--");
    if (raw.LastLedgerSequence) h += this._f("LastLedgerSeq", raw.LastLedgerSequence);
    if (raw.Flags !== undefined) h += this._f("Flags", "0x" + (raw.Flags >>> 0).toString(16));
    if (raw.TicketSequence !== undefined) h += this._f("TicketSeq", raw.TicketSequence);
    if (raw.OfferSequence !== undefined) h += this._f("OfferSeq", raw.OfferSequence);
    if (raw.Expiration !== undefined) h += this._f("Expiration", raw.Expiration);
    if (raw.Condition) h += this._f("Condition", `<span class="mono-s">${raw.Condition.substring(0, 30)}…</span>`);
    if (raw.Fulfillment) h += this._f("Fulfillment", `<span class="mono-s">${raw.Fulfillment.substring(0, 30)}…</span>`);
    if (raw.FinishAfter !== undefined) h += this._f("FinishAfter", raw.FinishAfter);
    if (raw.CancelAfter !== undefined) h += this._f("CancelAfter", raw.CancelAfter);
    if (raw.Domain) h += this._f("Domain", this._hex2ascii(raw.Domain));
    if (raw.EmailHash) h += this._f("EmailHash", raw.EmailHash);
    if (raw.TransferRate) h += this._f("TransferRate", raw.TransferRate);
    if (raw.RegularKey) h += this._f("RegularKey", `<span class="mono-s">${raw.RegularKey}</span>`);
    if (raw.NFTokenID) h += this._f("NFTokenID", `<span class="mono-s">${raw.NFTokenID}</span>`);
    if (raw.URI) h += this._f("URI", this._hex2ascii(raw.URI));
    if (raw.NFTokenTaxon !== undefined) h += this._f("Taxon", raw.NFTokenTaxon);
    if (raw.CheckID) h += this._f("CheckID", `<span class="mono-s">${raw.CheckID}</span>`);
    if (raw.Channel) h += this._f("Channel", `<span class="mono-s">${raw.Channel}</span>`);
    if (raw.SettleDelay) h += this._f("SettleDelay", raw.SettleDelay + "s");
    if (raw.SetFlag !== undefined) h += this._f("SetFlag", raw.SetFlag);
    if (raw.ClearFlag !== undefined) h += this._f("ClearFlag", raw.ClearFlag);
    if (raw.QualityIn) h += this._f("QualityIn", raw.QualityIn);
    if (raw.QualityOut) h += this._f("QualityOut", raw.QualityOut);
    if (raw.InvoiceID) h += this._f("InvoiceID", `<span class="mono-s">${raw.InvoiceID}</span>`);
    if (raw.Paths) h += this._f("Payment Paths", raw.Paths.length + " paths");
    h += "</div>";

    // ── MEMOS
    if (raw.Memos?.length) {
      h += `<div class="ds"><h3>MEMOS (${raw.Memos.length})</h3>`;
      for (const m of raw.Memos) {
        const d = m.Memo || {};
        if (d.MemoType) h += this._f("Type", this._hex2ascii(d.MemoType));
        if (d.MemoData) h += this._f("Data", this._hex2ascii(d.MemoData));
      }
      h += "</div>";
    }

    // ── METADATA
    if (meta.AffectedNodes) {
      h += '<div class="ds"><h3>METADATA</h3>';
      const cr = meta.AffectedNodes.filter(n => n.CreatedNode).length;
      const mo = meta.AffectedNodes.filter(n => n.ModifiedNode).length;
      const de = meta.AffectedNodes.filter(n => n.DeletedNode).length;
      h += this._f("Affected Nodes", meta.AffectedNodes.length);
      h += this._f("Created", `<span style="color:#00ff88">${cr}</span>`);
      h += this._f("Modified", `<span style="color:#00ccff">${mo}</span>`);
      h += this._f("Deleted", `<span style="color:#ff4444">${de}</span>`);
      h += "</div>";
    }

    // ── SIGNING
    h += '<div class="ds"><h3>SIGNING</h3>';
    if (raw.SigningPubKey) h += this._f("PubKey", `<span class="mono-s">${raw.SigningPubKey.substring(0, 30)}…</span>`);
    if (raw.TxnSignature) h += this._f("Signature", `<span class="mono-s">${raw.TxnSignature.substring(0, 30)}…</span>`);
    if (raw.Signers) h += this._f("Multi-Sig", raw.Signers.length + " signers");
    h += "</div>";

    // ── RAW JSON
    h += '<div class="ds">';
    h += '<h3 class="coll" onclick="this.parentElement.classList.toggle(\'expanded\')">RAW JSON  ▾</h3>';
    h += `<pre class="raw-json">${this._esc(JSON.stringify(raw, null, 2))}</pre>`;
    if (meta && Object.keys(meta).length) {
      h += '<h4 class="coll" onclick="this.nextElementSibling.classList.toggle(\'show\')">META JSON  ▾</h4>';
      h += `<pre class="raw-json">${this._esc(JSON.stringify(meta, null, 2))}</pre>`;
    }
    h += "</div>";

    return h;
  }

  // ── Helpers ──────────────────────────────────────────────

  _f(label, value) {
    return `<div class="df"><span class="dl">${label}:</span> <span class="dv">${value}</span></div>`;
  }

  _fmtAmt(amount, fee) {
    if (typeof amount === "string") {
      const xrp = parseInt(amount) / 1_000_000;
      return fee
        ? xrp.toFixed(6) + " XRP"
        : (xrp >= 1 ? xrp.toLocaleString(undefined, { maximumFractionDigits: 6 }) : xrp.toFixed(6)) + " XRP";
    }
    if (typeof amount === "object" && amount !== null) {
      const v = parseFloat(amount.value);
      const formatted = v >= 1 ? v.toLocaleString() : v.toString();
      return `${formatted} ${amount.currency} <span class="mono-s">(${(amount.issuer || "").substring(0, 12)}…)</span>`;
    }
    return "--";
  }

  _fmtXrp(val) {
    if (val >= 1000) return val.toLocaleString(undefined, { maximumFractionDigits: 0 }) + " XRP";
    if (val >= 1) return val.toLocaleString(undefined, { maximumFractionDigits: 2 }) + " XRP";
    return val.toFixed(6) + " XRP";
  }

  _hex2ascii(hex) {
    if (!hex) return "--";
    try {
      let s = "";
      for (let i = 0; i < hex.length; i += 2)
        s += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
      return s;
    } catch {
      return hex;
    }
  }

  _esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
}
