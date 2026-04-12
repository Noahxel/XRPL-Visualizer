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
const MIN_SCALE = 0.4;
const MAX_SCALE = 3.0;

/** Extract raw drops from a transaction object */
function extractDrops(tx) {
  const inner = tx?.tx_json || tx?.transaction || tx || {};
  const amount = inner.Amount || inner.DeliverMax || inner.TakerGets || inner.TakerPays;
  if (typeof amount === "string") return Math.max(1, parseInt(amount, 10));
  if (amount?.value) return Math.max(1, parseFloat(amount.value) * 1_000_000);
  return 50_000; // default ~0.05 XRP for non-amount tx types
}

/** Map raw drops to a visual scale in [MIN_SCALE, MAX_SCALE] (log scale) */
function dropsToScale(drops) {
  const minLog = 0; // log10(1)
  const maxLog = 12; // log10(1e12) = 1M XRP
  const log = Math.log10(Math.max(1, drops));
  const t = Math.min(1, Math.max(0, (log - minLog) / (maxLog - minLog)));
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
      },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        void main() {
          vAlpha = alpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
      depthTest: true,
    });

    const mesh = new THREE.Line(geometry, material);
    mesh.renderOrder = 2;
    this.scene.add(mesh);

    // Head dot
    const dotGeom = new THREE.SphereGeometry(BASE_DOT_SIZE, 6, 6);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const dot = new THREE.Mesh(dotGeom, dotMat);
    dot.renderOrder = 3;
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
      scale: 1,        // visual scale based on tx amount
      brightness: 1,   // alpha multiplier
      tailLength: TAIL_LENGTH,
      txRaw: null,     // stored for click inspection
      isOwn: false,    // true if this is the user's own transaction
      ownPulse: 0,     // pulse phase for own-tx glow
    };
  }

  fire(targetWorldPos, txType, txRaw, isOwn = false) {
    const laser = this.pool.pop();
    if (!laser) return;

    const color = TX_COLORS[txType] || DEFAULT_COLOR;

    // Derive visual scale from transaction amount
    const drops = extractDrops(txRaw);
    const scale = dropsToScale(drops);
    const t = (scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE); // 0..1

    // Brightness: dim for micro-txs, full for large ones
    const brightness = 0.25 + 0.75 * t;
    // Tail length: short for small, long for large
    const tailLength = 0.15 + 0.35 * t;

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
    laser.scale = scale;
    laser.brightness = brightness;
    laser.tailLength = tailLength;
    laser.txRaw = txRaw || null;
    laser.isOwn = isOwn;
    laser.ownPulse = 0;

    if (isOwn) {
      // Own transactions: bright magenta/white override
      laser.material.uniforms.color.value.set(0xff00ff);
      laser.dotMat.color.set(0xffffff);
      laser.brightness = 1;
      laser.tailLength = 0.5;
      laser.lifetime = LASER_LIFETIME * 1.4;
    } else {
      laser.material.uniforms.color.value.copy(color);
      laser.dotMat.color.copy(color);
    }
    laser.mesh.visible = true;
    laser.dot.visible = true;

    // Dot size reflects scale — bigger transactions = clearly larger dot
    const dotScale = 0.56 + t * 1.12; // 0.56x to 1.68x base size (+40% min, -40% max)
    laser.dot.scale.setScalar(dotScale);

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

      // Retire immediately when head reaches target
      if (t >= 0.7) {
        laser.mesh.visible = false;
        laser.dot.visible = false;
        this.pool.push(laser);
        this.active.splice(i, 1);
        continue;
      }

      const posAttr = laser.mesh.geometry.getAttribute("position");
      const alphaAttr = laser.mesh.geometry.getAttribute("alpha");

      // Head position along the arc: 0 -> 1 over the first 70% of lifetime
      const headT = t / 0.7;
      // Tail start — per-laser tail length
      const tailT = Math.max(0, headT - laser.tailLength);

      const globalFade = 1;

      let count = 0;
      for (let s = 0; s < ARC_SEGMENTS; s++) {
        const segT = s / (ARC_SEGMENTS - 1);
        // Map segment to the visible portion [tailT, headT]
        const arcT = tailT + segT * (headT - tailT);

        arcPoint(laser.originNorm, laser.targetNorm, arcT, ARC_ALTITUDE, _v1);
        posAttr.setXYZ(s, _v1.x, _v1.y, _v1.z);

        // Alpha: fade from 0 at tail to 1 at head, modulated by brightness
        const segAlpha = segT * segT * globalFade * laser.brightness;
        alphaAttr.setX(s, segAlpha);
        count++;
      }

      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      laser.mesh.geometry.setDrawRange(0, count);

      // Head dot at the leading point
      arcPoint(laser.originNorm, laser.targetNorm, headT, ARC_ALTITUDE, _v1);
      laser.dot.position.copy(_v1);
      laser.dot.visible = true;
      laser.dotMat.opacity = 1;

      // Own-transaction pulsing glow effect
      if (laser.isOwn) {
        laser.ownPulse += delta * 8;
        const pulse = 0.7 + 0.3 * Math.sin(laser.ownPulse);
        const dotPulse = 1.2 + 0.6 * Math.sin(laser.ownPulse * 1.3);
        const baseScale = 0.56 + ((laser.scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 1.12;
        laser.dot.scale.setScalar(baseScale * dotPulse);
        // Cycle between magenta and white
        const c = laser.material.uniforms.color.value;
        c.setRGB(1, pulse * 0.3, 1);
        laser.dotMat.color.setRGB(1, pulse, 1);
      }
    }
  }

  /** Return { txRaw, position } of a laser whose head dot is hovered, or null */
  getClickedLaser(raycaster) {
    let closest = null;
    let closestPos = null;
    let closestDist = 0.05; // max pick distance in world units
    for (const laser of this.active) {
      if (!laser.dot.visible) continue;
      const dist = raycaster.ray.distanceToPoint(laser.dot.position);
      if (dist < closestDist) {
        closestDist = dist;
        closest = laser.txRaw;
        closestPos = laser.dot.position.clone();
      }
    }
    return closest ? { txRaw: closest, position: closestPos } : null;
  }
}

export { TX_COLORS, DEFAULT_COLOR };
