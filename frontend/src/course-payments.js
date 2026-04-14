import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTS & COLORS — matching city-view style
   ═══════════════════════════════════════════════════════════════════════════ */
const CYAN      = new THREE.Color(0x00e5ff);
const GREEN     = new THREE.Color(0x00ff88);   // Payment color
const ORANGE    = new THREE.Color(0xffaa00);   // Customer
const PURPLE    = new THREE.Color(0x8866ff);   // Merchant
const BLUE      = new THREE.Color(0x0088ff);   // Network / ledger
const MAGENTA   = new THREE.Color(0xff00ff);
const DARK_BASE = 0x0a0a12;

/* Grid shader — same as city-view */
const GRID_V = `varying vec2 vWorld;
void main(){vWorld=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const GRID_F = `uniform float uFull;uniform float uReveal;
varying vec2 vWorld;
void main(){
  float dist=length(vWorld);
  float reveal=smoothstep(uReveal-30.0,uReveal,dist);
  if(reveal>0.99)discard;
  vec2 g=abs(fract(vWorld/uFull)-0.5)*2.0;
  float line=max(1.0-smoothstep(0.0,0.02,1.0-g.x),1.0-smoothstep(0.0,0.02,1.0-g.y));
  float fade=1.0-smoothstep(0.0,200.0,dist);
  float intensity=line*fade*(1.0-reveal);
  gl_FragColor=vec4(vec3(0.10,0.14,0.22)*intensity,intensity*0.5);
}`;

/* ═══════════════════════════════════════════════════════════════════════════
   SLIDE CONTENT — Payments course
   ═══════════════════════════════════════════════════════════════════════════ */
const SLIDES = [
  {
    title: "What is a Payment?",
    body: `A <strong>Payment</strong> is the most fundamental transaction on the XRP Ledger.<br><br>
It transfers <strong>XRP or tokens</strong> from one account to another — instantly, with near-zero fees, and settled in 3–5 seconds.`,
    scene: "intro",
  },
  {
    title: "Why XRPL Payments?",
    body: `Traditional payments can take <strong>days</strong> and involve multiple intermediaries.<br><br>
• <strong>Speed</strong> — settled in 3–5 seconds, not days<br>
• <strong>Cost</strong> — fees as low as 0.00001 XRP (~$0.00001)<br>
• <strong>Global</strong> — no borders, no banking hours<br>
• <strong>Final</strong> — once confirmed, it's irreversible and on-chain`,
    scene: "why",
  },
  {
    title: "The Actors",
    body: `Every payment involves:<br><br>
<span style="color:#ffaa00">◆ The Customer (Alice)</span> — sends XRP to pay for goods or services<br><br>
<span style="color:#8866ff">◆ The Merchant (Bob)</span> — receives the payment<br><br>
<span style="color:#0088ff">◆ The Ledger Network</span> — validates and records the transaction permanently`,
    scene: "actors",
  },
  {
    title: "Simple Transfer",
    body: `The most basic payment: <span style="color:#ffaa00">Alice</span> sends <strong>50 XRP</strong> directly to <span style="color:#8866ff">Bob</span>.<br><br>
She submits a <code>Payment</code> transaction specifying:<br>
• <strong>Destination:</strong> Bob's address<br>
• <strong>Amount:</strong> 50 XRP<br><br>
The network validates it, deducts the amount + a tiny fee from Alice, and credits Bob.`,
    scene: "simple",
  },
  {
    title: "Validation",
    body: `The XRPL uses a <strong>consensus protocol</strong> — no mining required.<br><br>
• Trusted validators agree on the transaction's validity<br>
• The payment is included in the next <strong>ledger close</strong> (every 3–5s)<br>
• Once closed, the payment is <strong>final and immutable</strong><br><br>
The network confirms: funds moved from Alice → Bob.`,
    scene: "validate",
  },
  {
    title: "Payment Confirmed",
    body: `The payment is complete! <span style="color:#8866ff">Bob</span> now has <strong>50 XRP</strong> more in his account.<br><br>
• The transaction hash serves as a permanent <strong>receipt</strong><br>
• Both accounts are updated atomically<br>
• No chargebacks, no reversals — it's settled<br><br>
The entire process took <strong>under 5 seconds</strong>.`,
    scene: "confirmed",
  },
  {
    title: "Destination Tags",
    body: `Some recipients (like exchanges) need a <strong>Destination Tag</strong> to identify who the payment is for.<br><br>
Think of it like a <strong>reference number</strong>:<br>
• The XRPL address is the bank<br>
• The destination tag is the account number<br><br>
<strong>Always check</strong> if a destination tag is required before sending!`,
    scene: "tags",
  },
  {
    title: "Partial Payments",
    body: `A special flag <code>tfPartialPayment</code> allows the delivered amount to be <strong>less than</strong> the specified amount.<br><br>
This is useful for:<br>
• Paying through <strong>order books</strong> with slippage<br>
• Cross-currency payments via <strong>pathfinding</strong><br><br>
⚠️ Recipients should always check the <code>delivered_amount</code> field, not just the amount.`,
    scene: "partial",
  },
  {
    title: "Summary",
    body: `<strong>XRPL Payments in a nutshell:</strong><br><br>
1. <span style="color:#ffaa00">Alice</span> submits a Payment → XRP leave her account<br>
2. The network validates in 3–5 seconds<br>
3. <span style="color:#8866ff">Bob</span> receives the XRP — final and irreversible<br><br>
<strong>Fast, cheap, global, trustless.</strong>`,
    scene: "summary",
  },
];

/* ═══════════════════════════════════════════════════════════════════════════
   COURSE VIEW CLASS — Payments
   ═══════════════════════════════════════════════════════════════════════════ */
export class CoursePayments {
  constructor(canvas, overlay) {
    this.canvas  = canvas;
    this.overlay = overlay;
    this.active  = false;
    this._animId = null;
    this._clock  = new THREE.Clock(false);
    this._step   = 0;

    /* Three.js — same setup as city-view */
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 4000);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.6, 0.55);
    this.composer.addPass(this.bloom);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 30;
    this.controls.maxDistance = 300;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.enabled = false;

    /* UI elements — shared with escrow course (same IDs) */
    this._slideEl     = document.getElementById("course-slide");
    this._titleEl     = document.getElementById("course-slide-title");
    this._bodyEl      = document.getElementById("course-slide-body");
    this._prevBtn     = document.getElementById("course-prev");
    this._nextBtn     = document.getElementById("course-next");
    this._progressEl  = document.getElementById("course-progress");
    this._closeBtn    = document.getElementById("course-close-btn");
    this._counterEl   = document.getElementById("course-counter");
    this._titleBar    = document.getElementById("course-title-bar");

    this._wireUI();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     PUBLIC
     ═════════════════════════════════════════════════════════════════════════ */
  open() {
    this.active = true;
    this._step = 0;

    this.canvas.style.display = "block";
    this.overlay.style.display = "block";
    this.overlay.classList.add("active");
    if (this._titleBar) this._titleBar.textContent = "PAYMENTS";

    this._resize();
    this._buildScene();
    this._updateSlide();

    this._gridReveal = 0;
    this._clock.start();
    this.controls.enabled = true;
    this._animate();

    this._resizeH = () => this._resize();
    window.addEventListener("resize", this._resizeH);
  }

  close() {
    this.active = false;
    if (this._animId) cancelAnimationFrame(this._animId);
    this._animId = null;
    this._clock.stop();
    this.canvas.style.display = "none";
    this.overlay.classList.remove("active");
    this.overlay.style.display = "none";
    if (this._resizeH) window.removeEventListener("resize", this._resizeH);
    this._teardown();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     UI WIRING
     ═════════════════════════════════════════════════════════════════════════ */
  _wireUI() {
    this._prevBtn?.addEventListener("click", () => { if (this.active) this._go(-1); });
    this._nextBtn?.addEventListener("click", () => { if (this.active) this._go(1); });
    this._closeBtn?.addEventListener("click", () => { if (this.active) this.close(); });

    this._keyH = (e) => {
      if (!this.active) return;
      if (e.key === "ArrowRight" || e.key === " ") this._go(1);
      if (e.key === "ArrowLeft") this._go(-1);
      if (e.key === "Escape") this.close();
    };
    window.addEventListener("keydown", this._keyH);
  }

  _go(dir) {
    const next = this._step + dir;
    if (next < 0 || next >= SLIDES.length) return;
    this._step = next;
    this._updateSlide();
    this._transitionScene();
  }

  _updateSlide() {
    const s = SLIDES[this._step];
    if (this._titleEl) this._titleEl.innerHTML = s.title;
    if (this._bodyEl)  this._bodyEl.innerHTML  = s.body;
    if (this._prevBtn) this._prevBtn.disabled = this._step === 0;
    if (this._nextBtn) this._nextBtn.disabled = this._step === SLIDES.length - 1;
    if (this._nextBtn) this._nextBtn.textContent = this._step === SLIDES.length - 1 ? "Done" : "Next ▸";
    if (this._counterEl) this._counterEl.textContent = `${this._step + 1} / ${SLIDES.length}`;
    if (this._progressEl) {
      this._progressEl.style.width = `${((this._step + 1) / SLIDES.length) * 100}%`;
    }
  }

  /* ═════════════════════════════════════════════════════════════════════════
     3D SCENE BUILDING
     ═════════════════════════════════════════════════════════════════════════ */
  _buildScene() {
    this._teardown();

    /* Ground grid */
    const gridGeo = new THREE.PlaneGeometry(400, 400);
    this._gridMat = new THREE.ShaderMaterial({
      uniforms: { uFull: { value: 15.5 }, uReveal: { value: 0 } },
      vertexShader: GRID_V, fragmentShader: GRID_F,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const ground = new THREE.Mesh(gridGeo, this._gridMat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(this._tag(ground));

    /* Lights */
    const amb = new THREE.AmbientLight(0x121220, 0.5);
    this.scene.add(this._tag(amb));
    const dir = new THREE.DirectionalLight(0x334466, 0.35);
    dir.position.set(50, 100, 30);
    this.scene.add(this._tag(dir));

    /* Stars */
    this._addStars();

    /* Background city */
    this._buildBackgroundCity();

    /* ── Customer figure (Alice) — left ────────────────────────────────── */
    this._customer = this._buildFigure(-45, 0, 0, ORANGE, "CUSTOMER");
    this.scene.add(this._customer.group);

    /* ── Merchant figure (Bob) — right ─────────────────────────────────── */
    this._merchant = this._buildFigure(45, 0, 0, PURPLE, "MERCHANT");
    this.scene.add(this._merchant.group);

    /* ── Network node (center) — represents the ledger ─────────────────── */
    this._network = this._buildNetwork(0, 0, 0);
    this.scene.add(this._network.group);

    /* ── Payment beam (laser between entities) ─────────────────────────── */
    this._beam = null;

    /* ── XRP coins ─────────────────────────────────────────────────────── */
    this._coins = [];
    this._coinGroup = new THREE.Group();
    this.scene.add(this._tag(this._coinGroup));

    /* Camera */
    this.controls.target.set(0, 15, 0);
    this.camera.position.set(0, 60, 100);
    this.controls.update();

    /* Dive animation */
    this._dive = {
      active: true, t: 0,
      from: new THREE.Vector3(0, 120, 160),
      to: new THREE.Vector3(50, 40, 70),
      look: new THREE.Vector3(0, 15, 0),
    };
    this.camera.position.copy(this._dive.from);
    this.camera.lookAt(this._dive.look);
    this.controls.enabled = false;

    /* Animation state */
    this._animState = {
      customerGlow: 0.04,
      merchantGlow: 0.04,
      networkGlow: 0.04,
      networkPulse: false,
      coinPhase: "none",
      coinProgress: 0,
      beamActive: false,
      beamColor: GREEN,
    };
  }

  /* ── Background city buildings ───────────────────────────────────────── */
  _buildBackgroundCity() {
    const colors = [CYAN, MAGENTA, GREEN, ORANGE, PURPLE, BLUE];
    for (let i = 0; i < 60; i++) {
      let x, z;
      do {
        x = (Math.random() - 0.5) * 300;
        z = (Math.random() - 0.5) * 300;
      } while (Math.abs(x) < 60 && Math.abs(z) < 35);

      const h = 8 + Math.random() * 55;
      const w = 5 + Math.random() * 8;
      const d = 5 + Math.random() * 8;
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate(0, h / 2, 0);

      const color = colors[Math.floor(Math.random() * colors.length)];
      const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: DARK_BASE, emissive: color, emissiveIntensity: 0.03,
        metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.85,
      }));
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo, 15),
        new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(0.3), transparent: true, opacity: 0.5 }),
      );
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.add(body); g.add(wire);
      this.scene.add(this._tag(g));
    }
  }

  /* ── Network node (ledger representation) ────────────────────────────── */
  _buildNetwork(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this._tag(group);

    /* Main octagonal structure */
    const coreGeo = new THREE.CylinderGeometry(8, 8, 12, 8);
    coreGeo.translate(0, 8, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: BLUE, emissiveIntensity: 0.04,
      metalness: 0.8, roughness: 0.3, transparent: true, opacity: 0.92,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo, 15),
      new THREE.LineBasicMaterial({ color: BLUE.clone().multiplyScalar(0.5), transparent: true, opacity: 0.8 }),
    ));

    /* Rotating ring */
    const ringGeo = new THREE.TorusGeometry(12, 0.5, 6, 32);
    ringGeo.translate(0, 8, 0);
    const ringMat = new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: CYAN, emissiveIntensity: 0.2,
      metalness: 0.9, roughness: 0.2,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    /* Top antenna / spire */
    const spireGeo = new THREE.CylinderGeometry(0.3, 1.5, 6, 6);
    spireGeo.translate(0, 17, 0);
    group.add(new THREE.Mesh(spireGeo, new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: CYAN, emissiveIntensity: 0.15,
      metalness: 0.9, roughness: 0.2,
    })));

    /* Pedestal */
    const pedGeo = new THREE.CylinderGeometry(14, 14, 2, 8);
    pedGeo.translate(0, 1, 0);
    group.add(new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: BLUE, emissiveIntensity: 0.02,
      metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.9,
    })));
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(pedGeo, 15),
      new THREE.LineBasicMaterial({ color: BLUE.clone().multiplyScalar(0.3) }),
    ));

    return { group, core, coreMat, ring, ringMat };
  }

  /* ── Figure (person) ─────────────────────────────────────────────────── */
  _buildFigure(x, y, z, color, label) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this._tag(group);

    /* Body */
    const bodyGeo = new THREE.BoxGeometry(6, 16, 5);
    bodyGeo.translate(0, 8, 0);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: color, emissiveIntensity: 0.04,
      metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.92,
    });
    group.add(new THREE.Mesh(bodyGeo, bodyMat));
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(bodyGeo, 15),
      new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(0.5), transparent: true, opacity: 0.8 }),
    ));

    /* Head */
    const headGeo = new THREE.CylinderGeometry(2.5, 2.5, 4.5, 8);
    headGeo.translate(0, 19, 0);
    const headMat = new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: color, emissiveIntensity: 0.06,
      metalness: 0.7, roughness: 0.4,
    });
    group.add(new THREE.Mesh(headGeo, headMat));
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(headGeo, 15),
      new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(0.6) }),
    ));

    /* Pedestal */
    const pedGeo = new THREE.BoxGeometry(10, 2, 8);
    pedGeo.translate(0, 1, 0);
    group.add(new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: color, emissiveIntensity: 0.02,
      metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.9,
    })));
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(pedGeo, 15),
      new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(0.3) }),
    ));

    /* Label bar */
    const lblGeo = new THREE.BoxGeometry(8, 1.2, 0.2);
    lblGeo.translate(0, 24, 0);
    group.add(new THREE.Mesh(lblGeo, new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: color, emissiveIntensity: 0.5,
      metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.8,
    })));

    return { group, bodyMat, headMat };
  }

  /* ── Stars ───────────────────────────────────────────────────────────── */
  _addStars() {
    const count = 5000;
    const verts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos(1 - Math.random());
      const r     = 800 + Math.random() * 600;
      verts[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
      verts[i * 3 + 1] = Math.abs(r * Math.cos(phi));
      verts[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, transparent: true, opacity: 0.5 });
    this.scene.add(this._tag(new THREE.Points(geo, mat)));
  }

  /* ── Payment beam ────────────────────────────────────────────────────── */
  _createBeam(fromX, toX, color) {
    this._removeBeam();
    const points = [];
    const steps = 30;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = fromX + (toX - fromX) * t;
      const y = 12 + Math.sin(t * Math.PI) * 10;
      points.push(new THREE.Vector3(x, y, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, linewidth: 2 });
    this._beam = new THREE.Line(geo, mat);
    this._tag(this._beam);
    this.scene.add(this._beam);
  }

  _removeBeam() {
    if (this._beam) {
      if (this._beam.parent) this._beam.parent.remove(this._beam);
      this._beam.geometry.dispose();
      this._beam.material.dispose();
      this._beam = null;
    }
  }

  /* ═════════════════════════════════════════════════════════════════════════
     SCENE TRANSITIONS
     ═════════════════════════════════════════════════════════════════════════ */
  _transitionScene() {
    const s = SLIDES[this._step].scene;
    const st = this._animState;

    this._clearCoins();
    this._removeBeam();

    switch (s) {
      case "intro":
        st.customerGlow = 0.04;
        st.merchantGlow = 0.04;
        st.networkGlow = 0.04;
        st.networkPulse = false;
        st.coinPhase = "none";
        this._moveCameraTo(50, 40, 70, 0, 15, 0);
        break;

      case "why":
        st.customerGlow = 0.08;
        st.merchantGlow = 0.08;
        st.networkGlow = 0.12;
        st.networkPulse = true;
        st.coinPhase = "none";
        this._moveCameraTo(0, 35, 85, 0, 15, 0);
        break;

      case "actors":
        st.customerGlow = 0.15;
        st.merchantGlow = 0.15;
        st.networkGlow = 0.15;
        st.networkPulse = false;
        st.coinPhase = "none";
        this._moveCameraTo(0, 50, 95, 0, 12, 0);
        break;

      case "simple":
        st.customerGlow = 0.25;
        st.merchantGlow = 0.04;
        st.networkGlow = 0.08;
        st.coinPhase = "toNetwork";
        st.coinProgress = 0;
        this._spawnCoins(-45, 0);
        this._createBeam(-45, 0, GREEN);
        this._moveCameraTo(15, 30, 60, -10, 12, 0);
        break;

      case "validate":
        st.customerGlow = 0.06;
        st.merchantGlow = 0.06;
        st.networkGlow = 0.3;
        st.networkPulse = true;
        st.coinPhase = "atNetwork";
        this._spawnCoinsAtNetwork();
        this._moveCameraTo(0, 28, 45, 0, 12, 0);
        break;

      case "confirmed":
        st.customerGlow = 0.04;
        st.merchantGlow = 0.3;
        st.networkGlow = 0.1;
        st.networkPulse = false;
        st.coinPhase = "toMerchant";
        st.coinProgress = 0;
        this._spawnCoins(0, 45);
        this._createBeam(0, 45, GREEN);
        this._moveCameraTo(-15, 30, 65, 10, 12, 0);
        break;

      case "tags":
        st.customerGlow = 0.15;
        st.merchantGlow = 0.2;
        st.networkGlow = 0.08;
        st.coinPhase = "none";
        this._moveCameraTo(30, 35, 60, 45, 15, 0);
        break;

      case "partial":
        st.customerGlow = 0.2;
        st.merchantGlow = 0.12;
        st.networkGlow = 0.15;
        st.coinPhase = "partial";
        st.coinProgress = 0;
        this._spawnPartialCoins();
        this._createBeam(-45, 45, ORANGE);
        this._moveCameraTo(0, 40, 80, 0, 12, 0);
        break;

      case "summary":
        st.customerGlow = 0.12;
        st.merchantGlow = 0.12;
        st.networkGlow = 0.12;
        st.networkPulse = false;
        st.coinPhase = "none";
        this._moveCameraTo(0, 55, 100, 0, 10, 0);
        break;
    }
  }

  /* ── Camera movement ─────────────────────────────────────────────────── */
  _moveCameraTo(x, y, z, lx, ly, lz) {
    this._camTween = {
      from: this.camera.position.clone(),
      to: new THREE.Vector3(x, y, z),
      lookFrom: this.controls.target.clone(),
      lookTo: new THREE.Vector3(lx, ly, lz),
      t: 0,
    };
  }

  /* ── Coin spawning ───────────────────────────────────────────────────── */
  _spawnCoins(fromX, toX) {
    this._clearCoins();
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.OctahedronGeometry(1.2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x000000, emissive: GREEN, emissiveIntensity: 0.6,
        metalness: 0.8, roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(fromX, 10 + Math.random() * 8, (Math.random() - 0.5) * 6);
      this._tag(mesh);
      this._coinGroup.add(mesh);
      this._coins.push({
        mesh, fromX, toX,
        fromY: 10 + Math.random() * 8,
        toY: 10 + Math.random() * 8,
        offset: i * 0.12,
      });
    }
  }

  _spawnCoinsAtNetwork() {
    this._clearCoins();
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.OctahedronGeometry(1.2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x000000, emissive: GREEN, emissiveIntensity: 0.6,
        metalness: 0.8, roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / 8) * Math.PI * 2;
      mesh.position.set(
        Math.cos(angle) * 10,
        8 + Math.sin(angle * 2) * 3,
        Math.sin(angle) * 10,
      );
      this._tag(mesh);
      this._coinGroup.add(mesh);
      this._coins.push({ mesh, orbiting: true, angle, offset: i * 0.5 });
    }
  }

  _spawnPartialCoins() {
    this._clearCoins();
    /* Full coins from customer toward merchant */
    for (let i = 0; i < 5; i++) {
      const geo = new THREE.OctahedronGeometry(1.2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x000000, emissive: GREEN, emissiveIntensity: 0.6,
        metalness: 0.8, roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(-45, 10 + Math.random() * 8, (Math.random() - 0.5) * 6);
      this._tag(mesh);
      this._coinGroup.add(mesh);
      this._coins.push({
        mesh, fromX: -45, toX: 45,
        fromY: 10 + Math.random() * 8, toY: 10 + Math.random() * 8,
        offset: i * 0.15, partial: false,
      });
    }
    /* Partial coins that fade out mid-way */
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.OctahedronGeometry(1.0, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x000000, emissive: ORANGE, emissiveIntensity: 0.5,
        metalness: 0.8, roughness: 0.2, transparent: true, opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(-45, 10 + Math.random() * 8, (Math.random() - 0.5) * 6);
      this._tag(mesh);
      this._coinGroup.add(mesh);
      this._coins.push({
        mesh, fromX: -45, toX: 0,
        fromY: 10 + Math.random() * 8, toY: 10 + Math.random() * 8,
        offset: 0.6 + i * 0.15, partial: true,
      });
    }
  }

  _clearCoins() {
    for (const c of this._coins) {
      if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
      c.mesh.geometry.dispose();
      c.mesh.material.dispose();
    }
    this._coins = [];
  }

  /* ═════════════════════════════════════════════════════════════════════════
     ANIMATION LOOP
     ═════════════════════════════════════════════════════════════════════════ */
  _animate() {
    if (!this.active) return;
    this._animId = requestAnimationFrame(() => this._animate());
    const dt = this._clock.getDelta();
    const el = this._clock.elapsedTime;
    const st = this._animState;

    /* Grid reveal */
    if (this._gridReveal < 300) {
      this._gridReveal += dt * 100;
      if (this._gridMat) this._gridMat.uniforms.uReveal.value = this._gridReveal;
    }

    /* Dive animation */
    if (this._dive && this._dive.active) {
      this._dive.t += dt * 0.3;
      const raw = Math.min(this._dive.t, 1);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this._dive.from, this._dive.to, ease);
      this.camera.lookAt(this._dive.look);
      if (raw >= 1) { this._dive.active = false; this.controls.enabled = true; }
    }

    /* Camera tween */
    if (this._camTween) {
      this._camTween.t += dt * 1.5;
      const raw = Math.min(this._camTween.t, 1);
      const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      this.camera.position.lerpVectors(this._camTween.from, this._camTween.to, ease);
      this.controls.target.lerpVectors(this._camTween.lookFrom, this._camTween.lookTo, ease);
      if (raw >= 1) this._camTween = null;
    }

    /* Network glow & ring rotation */
    if (this._network) {
      const ng = st.networkGlow + (st.networkPulse ? Math.sin(el * 3) * 0.1 : 0);
      this._network.coreMat.emissiveIntensity += (ng - this._network.coreMat.emissiveIntensity) * dt * 3;
      this._network.ring.rotation.y = el * 0.5;
      this._network.ring.rotation.x = Math.sin(el * 0.3) * 0.15;
      this._network.ringMat.emissiveIntensity = 0.2 + Math.sin(el * 2) * 0.1;
    }

    /* Figure glow */
    if (this._customer) {
      this._customer.bodyMat.emissiveIntensity += (st.customerGlow - this._customer.bodyMat.emissiveIntensity) * dt * 3;
    }
    if (this._merchant) {
      this._merchant.bodyMat.emissiveIntensity += (st.merchantGlow - this._merchant.bodyMat.emissiveIntensity) * dt * 3;
    }

    /* Coin animations */
    const phase = st.coinPhase;
    if (phase === "toNetwork" || phase === "toMerchant") {
      st.coinProgress += dt * 0.5;
      for (const c of this._coins) {
        const p = Math.min(1, Math.max(0, st.coinProgress - c.offset));
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        c.mesh.position.x = c.fromX + (c.toX - c.fromX) * ease;
        c.mesh.position.y = c.fromY + (c.toY - c.fromY) * ease + Math.sin(ease * Math.PI) * 8;
        c.mesh.rotation.x = el * 2 + c.offset;
        c.mesh.rotation.z = el * 1.5;
      }
    } else if (phase === "atNetwork") {
      for (const c of this._coins) {
        if (c.orbiting) {
          const a = c.angle + el * 1.2;
          c.mesh.position.x = Math.cos(a) * 10;
          c.mesh.position.z = Math.sin(a) * 10;
          c.mesh.position.y = 8 + Math.sin(el * 1.5 + c.offset) * 2;
          c.mesh.rotation.x = el * 0.8;
          c.mesh.rotation.z = el * 0.5;
        }
      }
    } else if (phase === "partial") {
      st.coinProgress += dt * 0.4;
      for (const c of this._coins) {
        const p = Math.min(1, Math.max(0, st.coinProgress - c.offset));
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        c.mesh.position.x = c.fromX + (c.toX - c.fromX) * ease;
        c.mesh.position.y = c.fromY + (c.toY - c.fromY) * ease + Math.sin(ease * Math.PI) * 8;
        c.mesh.rotation.x = el * 2 + c.offset;
        if (c.partial && p > 0.5) {
          c.mesh.material.opacity = Math.max(0, 1 - (p - 0.5) * 2);
        }
      }
    }

    /* Beam pulse */
    if (this._beam) {
      this._beam.material.opacity = 0.4 + Math.sin(el * 4) * 0.3;
    }

    this.controls.update();
    this.composer.render();
  }

  /* ═════════════════════════════════════════════════════════════════════════
     HELPERS
     ═════════════════════════════════════════════════════════════════════════ */
  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.bloom.resolution.set(w, h);
  }

  _teardown() {
    this._removeBeam();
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
    this._coins = [];
  }

  _tag(o) { o.userData._c = true; return o; }
}
