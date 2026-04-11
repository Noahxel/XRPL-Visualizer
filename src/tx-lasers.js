import * as THREE from "three";

// XRPL transaction type -> color mapping
const TX_COLORS = {
  Payment: new THREE.Color(0x00ff88), // green
  OfferCreate: new THREE.Color(0xffaa00), // orange
  OfferCancel: new THREE.Color(0xff6600), // dark orange
  TrustSet: new THREE.Color(0x00ccff), // cyan
  AccountSet: new THREE.Color(0x8866ff), // purple
  EscrowCreate: new THREE.Color(0xff00ff), // magenta
  EscrowFinish: new THREE.Color(0xff44aa), // pink
  EscrowCancel: new THREE.Color(0xff2244), // red
  NFTokenMint: new THREE.Color(0xffee00), // yellow
  NFTokenBurn: new THREE.Color(0xff4400), // red-orange
  NFTokenCreateOffer: new THREE.Color(0xffcc44), // gold
  NFTokenAcceptOffer: new THREE.Color(0x44ff88), // light green
  URITokenMint: new THREE.Color(0xddff00), // lime
  SetRegularKey: new THREE.Color(0x6688ff), // blue
  SignerListSet: new THREE.Color(0x4466cc), // navy
  DepositPreauth: new THREE.Color(0x44aaff), // sky blue
  CheckCreate: new THREE.Color(0xcc88ff), // lavender
  CheckCash: new THREE.Color(0xaa66ff), // violet
  CheckCancel: new THREE.Color(0x9944cc), // dark violet
  PaymentChannelCreate: new THREE.Color(0x00ffcc), // teal
  PaymentChannelClaim: new THREE.Color(0x00ddaa), // dark teal
  PaymentChannelFund: new THREE.Color(0x00bb88), // muted teal
  AMMCreate: new THREE.Color(0xff88ff), // light magenta
  AMMDeposit: new THREE.Color(0x88ffcc), // mint
  AMMWithdraw: new THREE.Color(0xff8844), // salmon
  AMMVote: new THREE.Color(0x88aaff), // periwinkle
  Clawback: new THREE.Color(0xff0044), // crimson
};

const DEFAULT_COLOR = new THREE.Color(0xaaaaaa);

const LASER_LIFETIME = 1.8; // seconds
const MAX_LASERS = 80;
const ARC_SEGMENTS = 32; // segments per arc curve
const ARC_ALTITUDE = 1.04; // height of arc above Earth surface (radius 1)
const TAIL_LENGTH = 0.35; // fraction of the arc visible as a fading tail

const BASE_DOT_SIZE = 0.006;
const MIN_SCALE = 0.5;
const MAX_SCALE = 3.0;

/** Convert an XRPL amount to a numeric drops value for sizing */
function amountToDrops(amount) {
  if (!amount) return 1_000_000; // 1 XRP default
  if (typeof amount === "string") return parseInt(amount, 10) || 1_000_000;
  // IOU — use a midrange default
  return 5_000_000;
}

/** Map drops to a visual scale factor (log-based) */
function dropsToScale(drops) {
  // Range: ~0.001 XRP (1000 drops) to ~1M XRP (1e12 drops)
  const logVal = Math.log10(Math.max(drops, 1000));
  // log10(1000)=3, log10(1e12)=12 → normalize to [0,1]
  const t = Math.min(1, Math.max(0, (logVal - 3) / 9));
  return MIN_SCALE + t * (MAX_SCALE - MIN_SCALE);
}

// Reusable vectors
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

/**
 * Compute a great-circle arc point between two unit vectors at parameter t [0,1],
 * lifted slightly above the sphere surface.
 */
function arcPoint(originNorm, targetNorm, t, altitude, out) {
  // Slerp between the two normalized directions
  const omega = Math.acos(
    Math.min(1, Math.max(-1, originNorm.dot(targetNorm))),
  );
  if (omega < 0.001) {
    out.lerpVectors(originNorm, targetNorm, t);
  } else {
    const sinOmega = Math.sin(omega);
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;
    out.set(
      originNorm.x * a + targetNorm.x * b,
      originNorm.y * a + targetNorm.y * b,
      originNorm.z * a + targetNorm.z * b,
    );
  }
  out.normalize();
  // Lift above surface with a slight parabolic bulge in the middle
  const bulge = 1 + (altitude - 1) + Math.sin(t * Math.PI) * 0.06;
  out.multiplyScalar(bulge);
}

export class TransactionLasers {
  constructor(scene, earthMesh) {
    this.scene = scene;
    this.earthMesh = earthMesh;
    this.pool = [];
    this.active = [];
    this.headWorldPosRef = null; // set from outside, live reference

    for (let i = 0; i < MAX_LASERS; i++) {
      const laser = this._createLaser();
      laser.mesh.visible = false;
      this.pool.push(laser);
    }
  }

  _createLaser() {
    const positions = new Float32Array(ARC_SEGMENTS * 3);
    const alphas = new Float32Array(ARC_SEGMENTS); // per-vertex opacity

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
    geometry.setDrawRange(0, 0);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(0xffffff) },
        lineWidth: { value: 1.0 },
      },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        uniform float lineWidth;
        void main() {
          vAlpha = alpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = lineWidth * 2.0;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(color, vAlpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      linewidth: 1,
    });

    const mesh = new THREE.Line(geometry, material);
    this.scene.add(mesh);

    // Head dot
    const dotGeom = new THREE.SphereGeometry(0.006, 6, 6);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    const dot = new THREE.Mesh(dotGeom, dotMat);
    dot.visible = false;
    this.scene.add(dot);

    return {
      mesh,
      dot,
      material,
      dotMat,
      age: 0,
      lifetime: LASER_LIFETIME,
      originNorm: new THREE.Vector3(),
      targetNorm: new THREE.Vector3(),
      txData: null, // full transaction info
      scale: 1, // visual scale based on amount
    };
  }

  fire(targetWorldPos, txType, txData) {
    const laser = this.pool.pop();
    if (!laser) return;

    const color = TX_COLORS[txType] || DEFAULT_COLOR;

    // Calculate scale from amount
    const inner = txData?.tx_json || txData?.transaction || txData || {};
    const rawAmount =
      inner.Amount || inner.DeliverMax || inner.TakerGets || inner.SendMax;
    const drops = amountToDrops(rawAmount);
    const scale = dropsToScale(drops);

    // Random point on Earth surface
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    laser.originNorm
      .set(
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi),
      )
      .normalize();

    laser.targetNorm.copy(targetWorldPos).normalize();

    laser.age = 0;
    laser.lifetime = LASER_LIFETIME;
    laser.material.uniforms.color.value.copy(color);
    laser.material.uniforms.lineWidth.value = scale;
    laser.dotMat.color.copy(color);
    laser.mesh.visible = true;
    laser.dot.visible = true;
    laser.dot.scale.setScalar(scale);
    laser.txData = txData || null;
    laser.scale = scale;

    // Reset geometry
    laser.mesh.geometry.setDrawRange(0, 0);

    this.active.push(laser);
  }

  update(delta) {
    // Update all active lasers to track the current head position
    const liveTarget = this.headWorldPosRef;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const laser = this.active[i];
      laser.age += delta;
      const t = laser.age / laser.lifetime;

      // Update target to live head position each frame
      if (liveTarget) {
        laser.targetNorm.copy(liveTarget).normalize();
      }

      if (t >= 1) {
        laser.mesh.visible = false;
        laser.dot.visible = false;
        laser.txData = null;
        this.pool.push(laser);
        this.active.splice(i, 1);
        continue;
      }

      const posAttr = laser.mesh.geometry.getAttribute("position");
      const alphaAttr = laser.mesh.geometry.getAttribute("alpha");

      // Head position along the arc: 0 -> 1 over lifetime
      const headT = Math.min(t / 0.7, 1); // head reaches target at 70% of lifetime
      // Tail start
      const tailT = Math.max(0, headT - TAIL_LENGTH);

      // Fade out after head arrives
      const globalFade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;

      let count = 0;
      for (let s = 0; s < ARC_SEGMENTS; s++) {
        const segT = s / (ARC_SEGMENTS - 1);
        // Map segment to the visible portion [tailT, headT]
        const arcT = tailT + segT * (headT - tailT);

        arcPoint(laser.originNorm, laser.targetNorm, arcT, ARC_ALTITUDE, _v1);
        posAttr.setXYZ(s, _v1.x, _v1.y, _v1.z);

        // Alpha: fade from 0 at tail to 1 at head
        const segAlpha = segT * segT * globalFade;
        alphaAttr.setX(s, segAlpha);
        count++;
      }

      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      laser.mesh.geometry.setDrawRange(0, count);

      // Head dot at the leading point
      arcPoint(laser.originNorm, laser.targetNorm, headT, ARC_ALTITUDE, _v1);
      laser.dot.position.copy(_v1);
      laser.dot.visible = globalFade > 0.1;
      laser.dotMat.opacity = globalFade;
    }
  }

  /** Raycast against active laser dots — returns txData or null */
  getClickedLaser(raycaster) {
    const dots = this.active
      .filter((l) => l.dot.visible && l.txData)
      .map((l) => l.dot);
    if (dots.length === 0) return null;
    const hits = raycaster.intersectObjects(dots);
    if (hits.length === 0) return null;
    // Find the laser that owns this dot
    const hitDot = hits[0].object;
    const laser = this.active.find((l) => l.dot === hitDot);
    return laser?.txData || null;
  }
}

export { TX_COLORS, DEFAULT_COLOR };
