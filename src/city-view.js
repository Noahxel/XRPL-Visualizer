import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════════════════════ */
const CELL      = 14;
const GAP       = 1.5;
const FULL      = CELL + GAP;
const MIN_H     = 12;
const MAX_H     = 110;
const BUILD_DUR = 2.0;

/* ── Helpers ── */
function amtDrops(a) {
  if (!a) return 1e6;
  if (typeof a === "string") return parseInt(a, 10) || 1e6;
  return 5e6;
}
function dropsT(d) {
  return Math.min(1, Math.max(0, (Math.log10(Math.max(d, 1000)) - 3) / 9));
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* ─── Subtle ground grid shader ──────────────────────────────────────────── */
const GRID_V = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GRID_F = /* glsl */ `
  uniform float uFull;
  uniform float uReveal;
  varying vec2 vWorld;
  void main() {
    float dist = length(vWorld);
    float reveal = smoothstep(uReveal - 30.0, uReveal, dist);
    if (reveal > 0.99) discard;
    vec2 g = abs(fract(vWorld / uFull) - 0.5) * 2.0;
    float lineX = 1.0 - smoothstep(0.0, 0.02, 1.0 - g.x);
    float lineZ = 1.0 - smoothstep(0.0, 0.02, 1.0 - g.y);
    float line = max(lineX, lineZ);
    float fade = 1.0 - smoothstep(0.0, 450.0, dist);
    float intensity = line * fade * (1.0 - reveal);
    vec3 col = vec3(0.10, 0.14, 0.22);
    gl_FragColor = vec4(col * intensity, intensity * 0.5);
  }
`;

/* ═══════════════════════════════════════════════════════════════════════════
   BUILDING SHAPE GENERATORS
   Each returns an Array of BufferGeometry with base at Y = 0.
   ═══════════════════════════════════════════════════════════════════════════ */
function makeSimpleTower(w, d, h) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  return [geo];
}

function makeSteppedTower(w, d, h) {
  const steps  = h > 65 ? 3 : 2;
  const fracs  = steps === 3 ? [0.38, 0.32, 0.30] : [0.48, 0.52];
  const shrink = steps === 3 ? [1.0, 0.72, 0.48]  : [1.0, 0.65];
  const parts  = [];
  let y = 0;
  for (let s = 0; s < steps; s++) {
    const sh  = h * fracs[s];
    const geo = new THREE.BoxGeometry(w * shrink[s], sh, d * shrink[s]);
    geo.translate(0, y + sh / 2, 0);
    parts.push(geo);
    y += sh;
  }
  return parts;
}

function makePodiumTower(w, d, h) {
  const podH = h * 0.22;
  const tH   = h - podH;
  const pod   = new THREE.BoxGeometry(w * 1.2, podH, d * 1.2);
  pod.translate(0, podH / 2, 0);
  const tower = new THREE.BoxGeometry(w * 0.52, tH, d * 0.52);
  tower.translate(0, podH + tH / 2, 0);
  return [pod, tower];
}

function makeLShape(w, d, h) {
  const wingH = h * (0.3 + Math.random() * 0.2);
  const main  = new THREE.BoxGeometry(w * 0.45, h, d * 0.85);
  main.translate(-w * 0.2, h / 2, 0);
  const wing = new THREE.BoxGeometry(w * 0.85, wingH, d * 0.4);
  wing.translate(0, wingH / 2, -d * 0.22);
  return [main, wing];
}

function makeCylindricalTower(w, d, h) {
  const r   = Math.min(w, d) * 0.42;
  const geo = new THREE.CylinderGeometry(r * 0.88, r, h, 16);
  geo.translate(0, h / 2, 0);
  return [geo];
}

function makeTowerWithSpire(w, d, h) {
  const bodyH = h * 0.8;
  const spH   = h * 0.28;
  const body  = new THREE.BoxGeometry(w, bodyH, d);
  body.translate(0, bodyH / 2, 0);
  const spire = new THREE.CylinderGeometry(0.2, w * 0.1, spH, 6);
  spire.translate(0, bodyH + spH / 2, 0);
  return [body, spire];
}

function makeTwinTower(w, d, h) {
  const gap = w * 0.1;
  const tw  = (w - gap) / 2;
  const h2  = h * (0.72 + Math.random() * 0.2);
  const podH = Math.min(h, h2) * 0.12;
  const pod = new THREE.BoxGeometry(w * 0.95, podH, d * 0.95);
  pod.translate(0, podH / 2, 0);
  const t1 = new THREE.BoxGeometry(tw * 0.9, h - podH, d * 0.75);
  t1.translate(-tw / 2 - gap / 2, podH + (h - podH) / 2, 0);
  const t2 = new THREE.BoxGeometry(tw * 0.9, h2 - podH, d * 0.75);
  t2.translate(tw / 2 + gap / 2, podH + (h2 - podH) / 2, 0);
  return [pod, t1, t2];
}

/** Select building shape based on height and randomness. */
function makeBuildingParts(w, d, h) {
  const r = Math.random();
  if (h > 75) {
    if (r > 0.82) return makeTwinTower(w, d, h);
    if (r > 0.58) return makeSteppedTower(w, d, h);
    if (r > 0.32) return makeTowerWithSpire(w, d, h);
    return makePodiumTower(w, d, h);
  }
  if (h > 40) {
    if (r > 0.72) return makeSteppedTower(w, d, h);
    if (r > 0.48) return makePodiumTower(w, d, h);
    if (r > 0.22) return makeLShape(w, d, h);
    return makeSimpleTower(w, d, h);
  }
  if (r > 0.65) return makeLShape(w, d, h);
  if (r > 0.35) return makeCylindricalTower(w, d, h);
  return makeSimpleTower(w, d, h);
}

/* ═══════════════════════════════════════════════════════════════════════════
   CityView
   ═══════════════════════════════════════════════════════════════════════════ */
export class CityView {
  constructor(canvas, overlay) {
    this.canvas   = canvas;
    this.overlay  = overlay;
    this.active   = false;
    this.buildings = [];
    this.popupEl  = document.getElementById("city-popup");
    this.gridCols = 0;
    this.gridRows = 0;
    this._clock   = new THREE.Clock(false);
    this._animId  = null;
    this._hovered = null;
    this._gridReveal = 0;
    this._allMeshes  = [];

    this._setupRenderer();
    this._setupScene();
    this._setupCamera();
    this._setupPost();
    this._setupControls();
    this._setupRaycast();
  }

  /* ── Renderer ─────────────────────────────────────────────────────────── */
  _setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, alpha: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
  }

  /* ── Scene + Stars (same as globe) ────────────────────────────────────── */
  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this._addStars();
  }

  _addStars() {
    const count = 8000;
    const geo   = new THREE.BufferGeometry();
    const pos   = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const r     = 50 + Math.random() * 200;
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos(2 * Math.random() - 1);
      pos[i]     = r * Math.sin(phi) * Math.cos(theta);
      pos[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i + 2] = r * Math.cos(phi);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.15 });
    this.scene.add(new THREE.Points(geo, mat));
  }

  /* ── Camera ───────────────────────────────────────────────────────────── */
  _setupCamera() {
    this.camera = new THREE.PerspectiveCamera(
      50, window.innerWidth / window.innerHeight, 0.5, 2000,
    );
  }

  /* ── Post-processing (subtle bloom) ───────────────────────────────────── */
  _setupPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.3, 0.6, 0.55,
    );
    this.composer.addPass(this.bloom);
  }

  /* ── Controls ─────────────────────────────────────────────────────────── */
  _setupControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping  = true;
    this.controls.dampingFactor  = 0.06;
    this.controls.minDistance    = 25;
    this.controls.maxDistance    = 500;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = Math.PI * 0.02;
    this.controls.target.set(0, 20, 0);
    this.controls.enabled = false;
  }

  /* ── Raycaster ────────────────────────────────────────────────────────── */
  _setupRaycast() {
    this._ray   = new THREE.Raycaster();
    this._mouse = new THREE.Vector2();
    this.canvas.addEventListener("click",     e => this._onClick(e));
    this.canvas.addEventListener("mousemove", e => this._onHover(e));
  }

  /* ═════════════════════════════════════════════════════════════════════════
     PUBLIC API
     ═════════════════════════════════════════════════════════════════════════ */
  open(blockData) {
    if (this.active) this._teardown();
    this.active = true;
    this.canvas.style.display  = "block";
    this.overlay.style.display = "block";
    this.overlay.classList.add("active");

    this._resize();
    this._build(blockData.transactions);

    const cx = ((this.gridCols - 1) * FULL) / 2;
    const cz = ((this.gridRows - 1) * FULL) / 2;
    this.controls.target.set(cx, 15, cz);

    this._dive = {
      active: true, t: 0,
      from: new THREE.Vector3(cx, 340, cz + 10),
      to:   new THREE.Vector3(cx + 55, 48, cz + 65),
      look: new THREE.Vector3(cx, 15, cz),
    };
    this.camera.position.copy(this._dive.from);
    this.camera.lookAt(this._dive.look);
    this.controls.enabled = false;

    this._gridReveal = 0;
    this._clock.start();
    this._animate();

    this._resizeH = () => this._resize();
    window.addEventListener("resize", this._resizeH);
  }

  close() {
    this.active = false;
    if (this._animId) cancelAnimationFrame(this._animId);
    this._animId = null;
    this._clock.stop();
    this.canvas.style.display  = "none";
    this.overlay.classList.remove("active");
    this.overlay.style.display = "none";
    if (this.popupEl) this.popupEl.classList.remove("visible");
    if (this._resizeH) window.removeEventListener("resize", this._resizeH);
    this._teardown();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     INTERNAL
     ═════════════════════════════════════════════════════════════════════════ */
  _resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  _teardown() {
    const rm = [];
    this.scene.traverse(c => { if (c.userData._c) rm.push(c); });
    for (const o of rm) {
      if (o.parent) o.parent.remove(o);
      o.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    }
    this.buildings  = [];
    this._allMeshes = [];
    this._hovered   = null;
  }

  _tag(o) { o.userData._c = true; return o; }

  /* ─── Build ─────────────────────────────────────────────────────────────── */
  _build(txs) {
    const placements = this._allocateGrid(txs);
    const tw = this.gridCols * FULL;
    const td = this.gridRows * FULL;
    this._addGround(tw, td);
    this._addBuildings(placements);
    this._addParticles(tw, td);
    this._addLights();
  }

  /* ─── Grid allocation with multi-cell support ─────────────────────────── */
  _allocateGrid(txs) {
    const n = txs.length;
    const totalCells = Math.ceil(n * 1.35);
    this.gridCols = Math.max(3, Math.ceil(Math.sqrt(totalCells * 1.15)));
    this.gridRows = Math.max(3, Math.ceil(totalCells / this.gridCols));

    const cols = this.gridCols;
    const rows = this.gridRows;
    const occupied = Array.from({ length: rows }, () => new Array(cols).fill(false));

    const items = txs.map(tx => {
      const drops = amtDrops(tx.amount);
      return { tx, drops, t: dropsT(drops) };
    });
    items.sort((a, b) => b.drops - a.drops);

    const placements = [];
    for (const item of items) {
      let placed = false;
      if (item.t > 0.75)
        placed = this._tryPlace(occupied, 2, 2, item, placements);
      if (!placed && item.t > 0.45)
        placed = this._tryPlace(occupied, 2, 1, item, placements)
              || this._tryPlace(occupied, 1, 2, item, placements);
      if (!placed)
        this._tryPlace(occupied, 1, 1, item, placements);
    }
    return placements;
  }

  _tryPlace(occ, cw, ch, item, out) {
    for (let r = 0; r <= this.gridRows - ch; r++) {
      for (let c = 0; c <= this.gridCols - cw; c++) {
        let free = true;
        for (let dr = 0; dr < ch && free; dr++)
          for (let dc = 0; dc < cw && free; dc++)
            if (occ[r + dr][c + dc]) free = false;
        if (free) {
          for (let dr = 0; dr < ch; dr++)
            for (let dc = 0; dc < cw; dc++)
              occ[r + dr][c + dc] = true;
          out.push({ ...item, col: c, row: r, cellW: cw, cellH: ch });
          return true;
        }
      }
    }
    return false;
  }

  /* ─── Ground Grid ─────────────────────────────────────────────────────── */
  _addGround(tw, td) {
    const pad = 120;
    const cx  = (this.gridCols - 1) * FULL / 2;
    const cz  = (this.gridRows - 1) * FULL / 2;

    const geo = new THREE.PlaneGeometry(tw + pad * 2, td + pad * 2);
    this._gridMat = new THREE.ShaderMaterial({
      uniforms: {
        uFull:   { value: FULL },
        uReveal: { value: 0 },
      },
      vertexShader:   GRID_V,
      fragmentShader: GRID_F,
      transparent: true,
      depthWrite:  false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, this._gridMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0, cz);
    this.scene.add(this._tag(mesh));
  }

  /* ─── Buildings ─────────────────────────────────────────────────────────── */
  _addBuildings(placements) {
    const cx = (this.gridCols - 1) * FULL / 2;
    const cz = (this.gridRows - 1) * FULL / 2;

    for (let i = 0; i < placements.length; i++) {
      const p  = placements[i];
      const tx = p.tx;
      const t  = p.t;

      // Footprint (multi-cell aware)
      const fw = p.cellW * CELL + Math.max(0, p.cellW - 1) * GAP;
      const fd = p.cellH * CELL + Math.max(0, p.cellH - 1) * GAP;

      // World position (center of footprint)
      const px = p.col * FULL + fw / 2;
      const pz = p.row * FULL + fd / 2;

      // Height with randomness for varied skyline
      const h = MIN_H + t * (MAX_H - MIN_H) * (0.78 + Math.random() * 0.44);

      const txType = tx.type || "Payment";
      const color  = (TX_COLORS[txType] || DEFAULT_COLOR).clone();

      // Fill factor — some buildings touch neighbors
      const fill = 0.82 + Math.random() * 0.14;
      const bw   = fw * fill;
      const bd   = fd * fill;

      // Generate geometry parts
      const geos = makeBuildingParts(bw, bd, h);

      // Dark body with subtle colored emissive
      const bodyMat = new THREE.MeshStandardMaterial({
        color:             0x0a0a12,
        emissive:          color,
        emissiveIntensity: 0.04,
        metalness:         0.7,
        roughness:         0.45,
        transparent:       true,
        opacity:           0.92,
      });

      // Colored wireframe edges
      const wireMat = new THREE.LineBasicMaterial({
        color:       color.clone().multiplyScalar(0.45),
        transparent: true,
        opacity:     0.75,
      });

      // Group for this building
      const group = new THREE.Group();
      group.position.set(px, 0, pz);
      this._tag(group);

      const meshes = [];
      for (const geo of geos) {
        const mesh = new THREE.Mesh(geo, bodyMat);
        mesh.userData.buildingIdx = i;
        group.add(mesh);
        meshes.push(mesh);

        const edgeGeo = new THREE.EdgesGeometry(geo, 15);
        group.add(new THREE.LineSegments(edgeGeo, wireMat));
      }

      this.scene.add(group);

      // Stagger: center → outward
      const dist    = Math.sqrt((px - cx) ** 2 + (pz - cz) ** 2);
      const maxDist = Math.sqrt(cx ** 2 + cz ** 2) || 1;
      const delay   = 0.5 + (dist / maxDist) * 1.5;

      this.buildings.push({
        group, meshes,
        data: tx, height: h, color,
        bodyMat, wireMat,
        delay,
        buildT:      0,
        hoverT:      0,
        hoverTarget: 0,
      });
    }

    // Cache all body meshes for raycasting
    this._allMeshes = this.buildings.flatMap(b => b.meshes);
  }

  /* ─── Subtle floating particles ─────────────────────────────────────────── */
  _addParticles(tw, td) {
    const N  = 600;
    const cx = (this.gridCols - 1) * FULL / 2;
    const cz = (this.gridRows - 1) * FULL / 2;
    const pos = new Float32Array(N * 3);
    this._partVel = new Float32Array(N * 3);

    for (let i = 0; i < N; i++) {
      pos[i * 3]     = cx + (Math.random() - 0.5) * (tw + 50);
      pos[i * 3 + 1] = 2 + Math.random() * 130;
      pos[i * 3 + 2] = cz + (Math.random() - 0.5) * (td + 50);
      this._partVel[i * 3]     = (Math.random() - 0.5) * 0.2;
      this._partVel[i * 3 + 1] = 0.12 + Math.random() * 0.3;
      this._partVel[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this._partMat = new THREE.PointsMaterial({
      color:       0x445566,
      size:        0.25,
      transparent: true,
      opacity:     0.35,
      depthWrite:  false,
    });
    this._particles = new THREE.Points(geo, this._partMat);
    this._tag(this._particles);
    this.scene.add(this._particles);
  }

  /* ─── Lighting ──────────────────────────────────────────────────────────── */
  _addLights() {
    const amb = new THREE.AmbientLight(0x121220, 0.5);
    this._tag(amb);
    this.scene.add(amb);

    const dir = new THREE.DirectionalLight(0x334466, 0.35);
    dir.position.set(50, 100, 30);
    this._tag(dir);
    this.scene.add(dir);
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ANIMATION LOOP
     ═════════════════════════════════════════════════════════════════════════ */
  _animate() {
    if (!this.active) return;
    this._animId = requestAnimationFrame(() => this._animate());
    const dt = this._clock.getDelta();
    const el = this._clock.elapsedTime;

    /* Camera dive */
    if (this._dive.active) {
      this._dive.t += dt * 0.32;
      const raw  = Math.min(this._dive.t, 1);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this._dive.from, this._dive.to, ease);
      this.camera.lookAt(this._dive.look);
      if (raw >= 1) {
        this._dive.active = false;
        this.controls.enabled = true;
      }
    }

    /* Grid reveal */
    this._gridReveal += dt * 100;
    if (this._gridMat) {
      this._gridMat.uniforms.uReveal.value = this._gridReveal;
    }

    /* Buildings: rise + hover interpolation */
    for (const b of this.buildings) {
      // Rise animation
      const since = el - b.delay;
      if (since < 0) {
        b.buildT = 0;
      } else {
        const raw = Math.min(since / BUILD_DUR, 1);
        b.buildT = 1 - Math.pow(1 - raw, 3.5);
      }

      // Smooth hover transition
      b.hoverT += (b.hoverTarget - b.hoverT) * Math.min(1, dt * 10);

      // Apply scale (rise + hover pop)
      b.group.scale.set(
        1 + b.hoverT * 0.025,
        b.buildT * (1 + b.hoverT * 0.02),
        1 + b.hoverT * 0.025,
      );

      // Apply hover material changes
      b.bodyMat.emissiveIntensity = 0.04 + b.hoverT * 0.12;
      b.wireMat.color.copy(b.color).multiplyScalar(0.45 + b.hoverT * 0.55);
    }

    /* Particle drift */
    if (this._particles) {
      const pa = this._particles.geometry.attributes.position.array;
      const v  = this._partVel;
      const tw = this.gridCols * FULL;
      const td = this.gridRows * FULL;
      const cx = (this.gridCols - 1) * FULL / 2;
      const cz = (this.gridRows - 1) * FULL / 2;
      for (let i = 0; i < pa.length / 3; i++) {
        pa[i * 3]     += v[i * 3] * dt;
        pa[i * 3 + 1] += v[i * 3 + 1] * dt;
        pa[i * 3 + 2] += v[i * 3 + 2] * dt;
        if (pa[i * 3 + 1] > 150) {
          pa[i * 3 + 1] = 2;
          pa[i * 3]     = cx + (Math.random() - 0.5) * (tw + 50);
          pa[i * 3 + 2] = cz + (Math.random() - 0.5) * (td + 50);
        }
      }
      this._particles.geometry.attributes.position.needsUpdate = true;
    }

    this.controls.update();
    this.composer.render();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     INTERACTION
     ═════════════════════════════════════════════════════════════════════════ */
  _updateMouse(e) {
    this._mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
    this._mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  _onClick(e) {
    if (!this.active || this._dive?.active) return;
    this._updateMouse(e);
    this._ray.setFromCamera(this._mouse, this.camera);
    const hits = this._ray.intersectObjects(this._allMeshes, false);
    if (hits.length) {
      const idx = hits[0].object.userData.buildingIdx;
      if (idx !== undefined) this._showPopup(this.buildings[idx]);
    } else {
      if (this.popupEl) this.popupEl.classList.remove("visible");
    }
  }

  _onHover(e) {
    if (!this.active || this._dive?.active) return;
    this._updateMouse(e);
    this._ray.setFromCamera(this._mouse, this.camera);
    const hits = this._ray.intersectObjects(this._allMeshes, false);

    const prev = this._hovered;
    this._hovered = null;

    if (hits.length) {
      const idx = hits[0].object.userData.buildingIdx;
      if (idx !== undefined) {
        this._hovered = this.buildings[idx];
        this._hovered.hoverTarget = 1;
      }
    }

    if (prev && prev !== this._hovered) prev.hoverTarget = 0;
    this.canvas.style.cursor = this._hovered ? "pointer" : "default";
  }

  /* ─── Detail popup ──────────────────────────────────────────────────────── */
  _showPopup(b) {
    if (!this.popupEl) return;
    const tx     = b.data;
    const txType = tx.type || "Unknown";
    const color  = TX_COLORS[txType] || DEFAULT_COLOR;
    const hex    = "#" + color.getHexString();
    const hash    = tx.hash        || "--";
    const account = tx.account     || "--";
    const dest    = tx.destination || "--";
    const amount  = tx.amount      || "--";
    const fee     = tx.fee         || "--";

    let amtS = "--";
    if (typeof amount === "string" && amount !== "--")
      amtS = (parseInt(amount, 10) / 1e6).toFixed(6) + " XRP";
    else if (amount?.value)
      amtS = esc(amount.value) + " " + esc(amount.currency);

    let feeS = "--";
    if (fee !== "--") feeS = (parseInt(fee, 10) / 1e6).toFixed(6) + " XRP";

    this.popupEl.innerHTML = `
      <button class="close-btn" id="city-popup-close">&times;</button>
      <h3 style="color:${hex};margin:0 0 10px;font-size:13px;letter-spacing:2px;
          border-bottom:1px solid ${hex}33;padding-bottom:8px;text-transform:uppercase;">
        ${esc(txType)}</h3>
      <div class="field"><span class="label">Hash:</span> ${esc(hash.substring(0, 24))}...</div>
      <div class="field"><span class="label">Account:</span> ${esc(account.substring(0, 20))}...</div>
      ${dest !== "--" ? `<div class="field"><span class="label">Dest:</span> ${esc(dest.substring(0, 20))}...</div>` : ""}
      <div class="field"><span class="label">Amount:</span> ${amtS}</div>
      <div class="field"><span class="label">Fee:</span> ${feeS}</div>
      <div class="field" style="margin-top:6px;opacity:0.5;">
        <span class="label">Height:</span> ${b.height.toFixed(0)}u
      </div>`;
    this.popupEl.classList.add("visible");
    document.getElementById("city-popup-close")?.addEventListener("click", () => {
      this.popupEl.classList.remove("visible");
    });
  }
}
