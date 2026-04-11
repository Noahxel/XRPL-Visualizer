import * as THREE from "three";

// XRPL transaction type -> color mapping
const TX_COLORS = {
  Payment:              new THREE.Color(0x00ffb3), // mint
  OfferCreate:          new THREE.Color(0xffaa00), // amber
  OfferCancel:          new THREE.Color(0xff6600), // orange
  TrustSet:             new THREE.Color(0x00ccff), // sky cyan
  AccountSet:           new THREE.Color(0x9966ff), // violet
  EscrowCreate:         new THREE.Color(0xff00ff), // magenta
  EscrowFinish:         new THREE.Color(0xff44aa), // pink
  EscrowCancel:         new THREE.Color(0xff2244), // crimson
  NFTokenMint:          new THREE.Color(0xffee00), // yellow
  NFTokenBurn:          new THREE.Color(0xff4400), // red-orange
  NFTokenCreateOffer:   new THREE.Color(0xffcc44), // gold
  NFTokenAcceptOffer:   new THREE.Color(0x44ff88), // green
  URITokenMint:         new THREE.Color(0xccff00), // lime
  SetRegularKey:        new THREE.Color(0x6688ff), // periwinkle
  SignerListSet:        new THREE.Color(0x4466cc), // navy
  DepositPreauth:       new THREE.Color(0x44aaff), // azure
  CheckCreate:          new THREE.Color(0xcc88ff), // lavender
  CheckCash:            new THREE.Color(0xaa66ff), // purple
  CheckCancel:          new THREE.Color(0x9944cc), // deep violet
  PaymentChannelCreate: new THREE.Color(0x00ffcc), // teal
  PaymentChannelClaim:  new THREE.Color(0x00ddaa), // sea green
  PaymentChannelFund:   new THREE.Color(0x00bb88), // muted teal
  AMMCreate:            new THREE.Color(0xff88ff), // light magenta
  AMMDeposit:           new THREE.Color(0x88ffcc), // aquamarine
  AMMWithdraw:          new THREE.Color(0xff8844), // salmon
  AMMVote:              new THREE.Color(0x88aaff), // sky blue
  Clawback:             new THREE.Color(0xff0044), // hot red
};

const DEFAULT_COLOR = new THREE.Color(0xaaaaaa);

const LASER_LIFETIME = 2.4;   // seconds a laser lives
const MAX_LASERS     = 80;
const ARC_SEGMENTS   = 64;    // points along the arc
const ARC_ALTITUDE   = 1.046; // radius above Earth surface

// Dot size for raycasting hit sphere — generous so small lasers are still clickable
const HIT_RADIUS  = 0.045;

// Amount → scale helpers
const MIN_SCALE = 0.55;
const MAX_SCALE = 3.0;

function amountToDrops(amount) {
  if (!amount) return 1_000_000;
  if (typeof amount === "string") return parseInt(amount, 10) || 1_000_000;
  return 5_000_000; // IOU default
}

function dropsToScale(drops) {
  const logVal = Math.log10(Math.max(drops, 1000));
  const t = Math.min(1, Math.max(0, (logVal - 3) / 9));
  return MIN_SCALE + t * (MAX_SCALE - MIN_SCALE);
}

// ─── Glow Point Sprite Shader ──────────────────────────────────────────────
//  Each point is a soft radial gradient: hot white core → colored glow → transparent edge.
const GLOW_VERT = /* glsl */`
  attribute float alpha;
  attribute float psize;
  varying float vAlpha;
  void main() {
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // Clamp depth so close-zoom can't blow up point sizes.
    // min 2.5 prevents explosion; max 24 prevents invisibility at far zoom.
    gl_PointSize = clamp(psize / max(-mv.z, 2.5), 1.2, 24.0);
    gl_Position  = projectionMatrix * mv;
  }
`;

const GLOW_FRAG = /* glsl */`
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    vec2  uv = gl_PointCoord - 0.5;
    float r  = length(uv) * 2.0;     // 0 = center, 1 = edge
    if (r > 1.0) discard;

    // Tighter halo so each point stays small/sleek
    float halo = pow(1.0 - r, 3.0);
    // Very tight hot core — the "fiber" center
    float core = pow(1.0 - r, 10.0);

    // Core bleaches toward white; outer halo is pure transaction color
    vec3 col = mix(color * 1.5, vec3(1.0), core * 0.9);

    gl_FragColor = vec4(col, halo * vAlpha);
    if (gl_FragColor.a < 0.005) discard;
  }
`;

// ─── Core Line Shader ──────────────────────────────────────────────────────
//  Thin bright line drawn on top of the glow for a crisp laser feel.
const CORE_VERT = /* glsl */`
  attribute float alpha;
  varying float vAlpha;
  void main() {
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORE_FRAG = /* glsl */`
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    // Slightly bleached color for the bright spine
    vec3 col = mix(color, vec3(1.0), 0.55);
    gl_FragColor = vec4(col, vAlpha * 0.9);
    if (gl_FragColor.a < 0.005) discard;
  }
`;

// Reusable work vector
const _v = new THREE.Vector3();

/** Great-circle arc point between two unit vectors at t ∈ [0,1], lifted above sphere. */
function arcPoint(a, b, t, altitude, out) {
  const omega = Math.acos(Math.min(1, Math.max(-1, a.dot(b))));
  if (omega < 0.001) {
    out.lerpVectors(a, b, t);
  } else {
    const s = Math.sin(omega);
    const wa = Math.sin((1 - t) * omega) / s;
    const wb = Math.sin(t * omega) / s;
    out.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb);
  }
  out.normalize();
  // Parabolic bulge peaks at midpoint
  const lift = altitude + Math.sin(t * Math.PI) * 0.055;
  out.multiplyScalar(lift);
}

// ─── TransactionLasers ────────────────────────────────────────────────────
export class TransactionLasers {
  constructor(scene) {
    this.scene  = scene;
    this.pool   = [];
    this.active = [];
    this.headWorldPosRef = null; // live Vector3 reference updated externally

    for (let i = 0; i < MAX_LASERS; i++) {
      const laser = this._createLaser();
      laser.glowPoints.visible = false;
      laser.coreLine.visible   = false;
      laser.dot.visible        = false;
      this.pool.push(laser);
    }
  }

  _createLaser() {
    const N = ARC_SEGMENTS;

    // ── Glow trail (THREE.Points) ──────────────────────────────────────
    const gPositions = new Float32Array(N * 3);
    const gAlphas    = new Float32Array(N);
    const gSizes     = new Float32Array(N);

    const gGeom = new THREE.BufferGeometry();
    gGeom.setAttribute("position", new THREE.BufferAttribute(gPositions, 3));
    gGeom.setAttribute("alpha",    new THREE.BufferAttribute(gAlphas, 1));
    gGeom.setAttribute("psize",    new THREE.BufferAttribute(gSizes, 1));
    gGeom.setDrawRange(0, 0);

    const gMat = new THREE.ShaderMaterial({
      uniforms:       { color: { value: new THREE.Color(0xffffff) } },
      vertexShader:   GLOW_VERT,
      fragmentShader: GLOW_FRAG,
      transparent:    true,
      blending:       THREE.AdditiveBlending,
      depthWrite:     false,
    });

    const glowPoints = new THREE.Points(gGeom, gMat);
    this.scene.add(glowPoints);

    // ── Core line (THREE.Line) ─────────────────────────────────────────
    const lPositions = new Float32Array(N * 3);
    const lAlphas    = new Float32Array(N);

    const lGeom = new THREE.BufferGeometry();
    lGeom.setAttribute("position", new THREE.BufferAttribute(lPositions, 3));
    lGeom.setAttribute("alpha",    new THREE.BufferAttribute(lAlphas, 1));
    lGeom.setDrawRange(0, 0);

    const lMat = new THREE.ShaderMaterial({
      uniforms:       { color: { value: new THREE.Color(0xffffff) } },
      vertexShader:   CORE_VERT,
      fragmentShader: CORE_FRAG,
      transparent:    true,
      blending:       THREE.AdditiveBlending,
      depthWrite:     false,
    });

    const coreLine = new THREE.Line(lGeom, lMat);
    this.scene.add(coreLine);

    // ── Hit sphere (invisible, used only for raycasting) ───────────────
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(HIT_RADIUS, 6, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    dot.visible = false;
    this.scene.add(dot);

    return {
      glowPoints, gMat,
      coreLine,   lMat,
      dot,
      age: 0,
      lifetime: LASER_LIFETIME,
      originNorm: new THREE.Vector3(),
      targetNorm: new THREE.Vector3(),
      txData: null,
      scale: 1,
    };
  }

  fire(targetWorldPos, txType, txData) {
    const laser = this.pool.pop();
    if (!laser) return;

    const color = TX_COLORS[txType] || DEFAULT_COLOR;

    // Derive scale from transaction amount
    const inner  = txData?.tx_json || txData?.transaction || txData || {};
    const raw    = inner.Amount || inner.DeliverMax || inner.TakerGets || inner.SendMax;
    const scale  = dropsToScale(amountToDrops(raw));

    // Random origin on Earth surface
    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    laser.originNorm.set(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi),
    ).normalize();

    laser.targetNorm.copy(targetWorldPos).normalize();
    laser.age      = 0;
    laser.lifetime = LASER_LIFETIME;
    laser.scale    = scale;
    laser.txData   = txData || null;

    laser.gMat.uniforms.color.value.copy(color);
    laser.lMat.uniforms.color.value.copy(color);

    laser.glowPoints.visible = true;
    laser.coreLine.visible   = true;
    laser.dot.visible        = true;

    laser.glowPoints.geometry.setDrawRange(0, 0);
    laser.coreLine.geometry.setDrawRange(0, 0);

    this.active.push(laser);
  }

  update(delta) {
    const liveTarget = this.headWorldPosRef;

    // Fraction of lifetime spent in the draw phase (head travels origin→target).
    // The remaining time is the retract phase (tail chases head, erasing from origin).
    const DRAW_END = 0.58;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const laser = this.active[i];
      laser.age += delta;
      const t = laser.age / laser.lifetime;

      // Always track live ring head while drawing
      if (liveTarget && t < DRAW_END) {
        laser.targetNorm.copy(liveTarget).normalize();
      }

      // Retire
      if (t >= 1) {
        laser.glowPoints.visible = false;
        laser.coreLine.visible   = false;
        laser.dot.visible        = false;
        laser.txData             = null;
        this.pool.push(laser);
        this.active.splice(i, 1);
        continue;
      }

      // ── Two-phase bridge animation ──────────────────────────────────
      //
      //  Phase 1 — DRAW  (t: 0 → DRAW_END)
      //    headT: 0 → 1  (bright tip travels from Earth surface to ring)
      //    tailT: 0       (tail anchored at origin the whole time)
      //
      //  Phase 2 — RETRACT  (t: DRAW_END → 1)
      //    headT: 1       (head locked at ring — target frozen from Phase 1)
      //    tailT: 0 → 1   (tail erases the bridge from origin toward ring)
      //
      let headT, tailT, globalAlpha;

      if (t < DRAW_END) {
        // ease-out so the head arrives smoothly
        const f = t / DRAW_END;
        headT       = 1 - (1 - f) * (1 - f);   // quadratic ease-out
        tailT       = 0;
        globalAlpha = 1.0;
      } else {
        const f = (t - DRAW_END) / (1.0 - DRAW_END); // 0 → 1
        headT       = 1.0;
        tailT       = f * f * f;                // cubic ease-in: holds briefly, then fast erase
        globalAlpha = 1.0 - f * 0.35;          // gentle fade during retraction
      }

      // ── Point sizes ─────────────────────────────────────────────────
      const headPsize = Math.min(20 * laser.scale, 44);
      const tailPsize = 7;

      // ── Update geometry buffers ──────────────────────────────────────
      const gGeom  = laser.glowPoints.geometry;
      const lGeom  = laser.coreLine.geometry;
      const gPos   = gGeom.getAttribute("position");
      const gAlpha = gGeom.getAttribute("alpha");
      const gSize  = gGeom.getAttribute("psize");
      const lPos   = lGeom.getAttribute("position");
      const lAlpha = lGeom.getAttribute("alpha");
      const N      = ARC_SEGMENTS;

      for (let s = 0; s < N; s++) {
        const segFrac = s / (N - 1);             // 0 = tail end, 1 = head end
        const arcT    = tailT + segFrac * (headT - tailT);

        arcPoint(laser.originNorm, laser.targetNorm, arcT, ARC_ALTITUDE, _v);

        gPos.setXYZ(s, _v.x, _v.y, _v.z);
        lPos.setXYZ(s, _v.x, _v.y, _v.z);

        // Alpha: during draw the head is the bright leading edge;
        //        during retract the whole bridge is uniformly lit.
        const a = t < DRAW_END
          ? (0.35 + 0.65 * segFrac) * globalAlpha  // dim tail → bright head
          : (0.55 + 0.45 * segFrac) * globalAlpha; // mostly uniform, slight head bias
        gAlpha.setX(s, a);
        lAlpha.setX(s, a * 0.65);

        // Size: quadratic ramp from thin tail to glowing head
        const sf   = segFrac * segFrac;
        const size = tailPsize + (headPsize - tailPsize) * sf;
        gSize.setX(s, size);
      }

      gPos.needsUpdate   = true;
      gAlpha.needsUpdate = true;
      gSize.needsUpdate  = true;
      lPos.needsUpdate   = true;
      lAlpha.needsUpdate = true;

      gGeom.setDrawRange(0, N);
      lGeom.setDrawRange(0, N);

      // Place hit sphere at the arc head
      arcPoint(laser.originNorm, laser.targetNorm, headT, ARC_ALTITUDE, _v);
      laser.dot.position.copy(_v);
    }
  }

  /** Returns txData for the laser whose hit sphere was clicked, or null. */
  getClickedLaser(raycaster) {
    const dots = this.active
      .filter((l) => l.dot.visible && l.txData)
      .map((l) => l.dot);
    if (dots.length === 0) return null;
    const hits = raycaster.intersectObjects(dots);
    if (hits.length === 0) return null;
    const hitDot = hits[0].object;
    return this.active.find((l) => l.dot === hitDot)?.txData || null;
  }
}

export { TX_COLORS, DEFAULT_COLOR };
