import * as THREE from "three";

const RING_RADIUS = 1.03;
const MAX_POINTS = 512;
const DRAW_SPEED = 0.08; // radians per second — how fast the line extends
const VISIBLE_FRACTION = 0.8; // show 80% of a full circle
const VISIBLE_ANGLE = Math.PI * 2 * VISIBLE_FRACTION;
const FADE_ZONE = 0.2; // last 20% of visible tail fades out

export { RING_RADIUS };

export class BlockchainRing {
  constructor(parentGroup) {
    this.parent = parentGroup;
    this.progress = 0; // total radians traveled (never resets)
    this.headWorldPos = new THREE.Vector3();

    // Geometry with per-vertex alpha
    const positions = new Float32Array(MAX_POINTS * 3);
    const alphas = new Float32Array(MAX_POINTS);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    this.geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
    this.geometry.setDrawRange(0, 0);

    // Custom shader for per-vertex fading
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        baseColor: { value: new THREE.Color(0x00aacc) },
        headColor: { value: new THREE.Color(0x66ffee) },
      },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        varying float vT;
        void main() {
          vAlpha = alpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 baseColor;
        uniform vec3 headColor;
        varying float vAlpha;
        void main() {
          vec3 col = mix(baseColor, headColor, vAlpha * vAlpha);
          gl_FragColor = vec4(col, vAlpha * 0.9);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.line = new THREE.Line(this.geometry, this.material);
    this.parent.add(this.line);

    // Glow line
    this.glowMaterial = new THREE.ShaderMaterial({
      uniforms: {
        baseColor: { value: new THREE.Color(0x00aacc) },
        headColor: { value: new THREE.Color(0x66ffee) },
      },
      vertexShader: this.material.vertexShader,
      fragmentShader: `
        uniform vec3 baseColor;
        uniform vec3 headColor;
        varying float vAlpha;
        void main() {
          vec3 col = mix(baseColor, headColor, vAlpha * vAlpha);
          gl_FragColor = vec4(col, vAlpha * 0.25);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowLine = new THREE.Line(this.geometry, this.glowMaterial);
    this.glowLine.scale.setScalar(1.005);
    this.parent.add(this.glowLine);

    // Head dot
    const dotGeom = new THREE.SphereGeometry(0.008, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    this.headDot = new THREE.Mesh(dotGeom, dotMat);
    this.parent.add(this.headDot);

    this._rebuildPoints();
  }

  _rebuildPoints() {
    const posAttr = this.geometry.getAttribute("position");
    const alphaAttr = this.geometry.getAttribute("alpha");

    const headAngle = this.progress % (Math.PI * 2);
    // Ramp up visible length on first pass, then cap at 80%
    const visibleAngle = Math.min(this.progress, VISIBLE_ANGLE);
    const pointCount = Math.max(
      2,
      Math.floor((visibleAngle / (Math.PI * 2)) * MAX_POINTS),
    );

    for (let i = 0; i < pointCount; i++) {
      const t = i / (pointCount - 1); // 0 = tail, 1 = head
      const angle = headAngle - visibleAngle + t * visibleAngle;

      const x = Math.cos(angle) * RING_RADIUS;
      const z = Math.sin(angle) * RING_RADIUS;

      posAttr.setXYZ(i, x, 0, z);

      // Alpha: fully opaque for most of the line, fade out quickly at the tail
      let alpha;
      if (t < FADE_ZONE) {
        // Smooth cubic fade in the tail zone: 0 at t=0, 1 at t=FADE_ZONE
        const f = t / FADE_ZONE;
        alpha = f * f * f;
      } else {
        alpha = 1.0;
      }
      alphaAttr.setX(i, alpha);
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    this.geometry.setDrawRange(0, pointCount);

    // Head dot
    this.headDot.position.set(
      Math.cos(headAngle) * RING_RADIUS,
      0,
      Math.sin(headAngle) * RING_RADIUS,
    );
    this.headDot.getWorldPosition(this.headWorldPos);
  }

  /** Returns the current head angle (mod 2PI) in local space */
  getHeadAngle() {
    return this.progress % (Math.PI * 2);
  }

  /** Returns the tail angle in local space */
  getTailAngle() {
    const visible = Math.min(this.progress, VISIBLE_ANGLE);
    return (this.progress - visible) % (Math.PI * 2);
  }

  /**
   * Get opacity for a block at a given absolute progress value.
   * Returns 0 if the block should be fully gone, 0-1 in the fade zone.
   */
  getBlockOpacity(blockProgress) {
    const tailProgress = this.progress - Math.min(this.progress, VISIBLE_ANGLE);
    const distFromTail = blockProgress - tailProgress;
    const visibleAngle = Math.min(this.progress, VISIBLE_ANGLE);

    if (visibleAngle < 0.01) return 0;
    if (distFromTail < 0) return 0; // past the tail = gone

    const t = distFromTail / visibleAngle; // 0=tail, 1=head
    if (t > 1.05) return 0;

    // Fade zone at the tail end
    if (t < FADE_ZONE) {
      const f = t / FADE_ZONE;
      return f * f * f;
    }
    return 1.0;
  }

  update(delta) {
    this.progress += delta * DRAW_SPEED;
    this._rebuildPoints();

    // Pulse the head dot
    const pulse = 0.8 + Math.sin(Date.now() * 0.008) * 0.2;
    this.headDot.material.opacity = pulse;
    this.headDot.scale.setScalar(0.8 + pulse * 0.4);
  }
}
