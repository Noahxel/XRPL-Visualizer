import * as THREE from "three";

const LIFETIME    = 5.0;  // total seconds
const STREAK_TIME = 2.0;  // seconds the head is moving
const SEGMENTS    = 36;
const SPEED       = 38;   // world units / second
const TAIL_LEN    = 22;   // max tail length in world units

const _camDir = new THREE.Vector3();
const _right  = new THREE.Vector3();
const _up2    = new THREE.Vector3();
const _yUp    = new THREE.Vector3(0, 1, 0);

export class ShootingStars {
  constructor(scene, camera) {
    this.scene  = scene;
    this.camera = camera;
    this.active = [];
  }

  fire() {
    this.camera.getWorldDirection(_camDir);
    _right.crossVectors(_camDir, _yUp).normalize();
    _up2.crossVectors(_right, _camDir).normalize();

    const r = 78 + Math.random() * 22;

    // Start: in the upper half of the current view
    const startDir = _camDir.clone()
      .addScaledVector(_right, (Math.random() - 0.5) * 0.6)
      .addScaledVector(_up2,   Math.random() * 0.5 + 0.15)
      .normalize();
    const start = startDir.multiplyScalar(r);

    // Direction: mostly lateral with a downward bias
    const sign = Math.random() > 0.5 ? 1 : -1;
    const dir = _right.clone()
      .multiplyScalar(sign)
      .addScaledVector(_up2, -(0.25 + Math.random() * 0.35))
      .normalize();

    const positions = new Float32Array(SEGMENTS * 3);
    const alphas    = new Float32Array(SEGMENTS);
    const tVals     = new Float32Array(SEGMENTS);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("alpha",    new THREE.BufferAttribute(alphas,    1));
    geometry.setAttribute("tVal",     new THREE.BufferAttribute(tVals,     1));
    geometry.setDrawRange(0, SEGMENTS);

    const material = new THREE.ShaderMaterial({
      uniforms: {
        headColor: { value: new THREE.Color(0xddf6ff) },
        tailColor: { value: new THREE.Color(0xffcc33) },
      },
      vertexShader: `
        attribute float alpha;
        attribute float tVal;
        varying float vAlpha;
        varying float vT;
        void main() {
          vAlpha = alpha;
          vT = tVal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 headColor;
        uniform vec3 tailColor;
        varying float vAlpha;
        varying float vT;
        void main() {
          vec3 col = mix(tailColor, headColor, pow(vT, 0.4));
          gl_FragColor = vec4(col, vAlpha);
        }
      `,
      transparent: true,
      blending:    THREE.AdditiveBlending,
      depthWrite:  false,
      depthTest:   false,
    });

    const mesh = new THREE.Line(geometry, material);
    mesh.renderOrder = 10;
    this.scene.add(mesh);

    this.active.push({ mesh, geometry, material, start: start.clone(), dir: dir.clone(), age: 0 });
  }

  update(delta) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i];
      s.age += delta;

      if (s.age >= LIFETIME) {
        this.scene.remove(s.mesh);
        s.geometry.dispose();
        s.material.dispose();
        this.active.splice(i, 1);
        continue;
      }

      const posAttr   = s.geometry.getAttribute("position");
      const alphaAttr = s.geometry.getAttribute("alpha");
      const tAttr     = s.geometry.getAttribute("tVal");

      const headDist   = Math.min(s.age, STREAK_TIME) * SPEED;
      const globalFade = s.age < STREAK_TIME
        ? 1.0
        : 1.0 - (s.age - STREAK_TIME) / (LIFETIME - STREAK_TIME);

      // Brief initial flash
      const flashBoost = s.age < 0.25 ? 1.0 + (1.0 - s.age / 0.25) * 1.2 : 1.0;

      for (let seg = 0; seg < SEGMENTS; seg++) {
        const segT = seg / (SEGMENTS - 1); // 0 = tail, 1 = head
        const dist = headDist - (1.0 - segT) * TAIL_LEN;

        if (dist < 0) {
          posAttr.setXYZ(seg, s.start.x, s.start.y, s.start.z);
          alphaAttr.setX(seg, 0);
          tAttr.setX(seg, 0);
        } else {
          posAttr.setXYZ(seg,
            s.start.x + s.dir.x * dist,
            s.start.y + s.dir.y * dist,
            s.start.z + s.dir.z * dist,
          );
          alphaAttr.setX(seg, segT * segT * globalFade * flashBoost);
          tAttr.setX(seg, segT);
        }
      }

      posAttr.needsUpdate   = true;
      alphaAttr.needsUpdate = true;
      tAttr.needsUpdate     = true;
    }
  }
}
