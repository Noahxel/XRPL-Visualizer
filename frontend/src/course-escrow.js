import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/* ═══════════════════════════════════════════════════════════════════════════
   CONSTANTS & COLORS — matching city-view style
   ═══════════════════════════════════════════════════════════════════════════ */
const CYAN      = new THREE.Color(0x00e5ff);
const MAGENTA   = new THREE.Color(0xff00ff);   // Escrow color
const GREEN     = new THREE.Color(0x00ff88);   // Payment/money color
const ORANGE    = new THREE.Color(0xffaa00);   // Buyer
const PURPLE    = new THREE.Color(0x8866ff);   // Seller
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
   SLIDE CONTENT — Escrow course
   ═══════════════════════════════════════════════════════════════════════════ */
const SLIDES = [
  {
    title: "Qu'est-ce qu'un Escrow ?",
    body: `Un <strong>Escrow</strong> (séquestre) est un mécanisme qui bloque des fonds XRP dans un coffre-fort numérique.<br><br>
Les fonds ne peuvent être libérés que lorsque des <strong>conditions précises</strong> sont remplies — ni l'acheteur, ni le vendeur ne peut y toucher entre-temps.`,
    scene: "intro",
  },
  {
    title: "Pourquoi utiliser un Escrow ?",
    body: `L'escrow résout le <strong>problème de confiance</strong> entre deux parties :<br><br>
• <strong>Protection</strong> — l'acheteur est sûr que l'argent n'ira au vendeur qu'une fois les conditions remplies<br>
• <strong>Sécurité</strong> — le vendeur sait que les fonds existent vraiment<br>
• <strong>Automatisation</strong> — pas besoin d'intermédiaire humain, le ledger fait tout`,
    scene: "why",
  },
  {
    title: "Les acteurs",
    body: `Dans un escrow XRPL, trois éléments entrent en jeu :<br><br>
<span style="color:#ffaa00">◆ L'Acheteur (Alice)</span> — crée l'escrow et y dépose des XRP<br><br>
<span style="color:#8866ff">◆ Le Vendeur (Bob)</span> — recevra les fonds si les conditions sont remplies<br><br>
<span style="color:#ff00ff">◆ Le Coffre-fort (Escrow)</span> — garde les fonds verrouillés sur le ledger`,
    scene: "actors",
  },
  {
    title: "Étape 1 — Création",
    body: `<span style="color:#ffaa00">Alice</span> envoie une transaction <code>EscrowCreate</code> sur le ledger.<br><br>
Elle précise :<br>
• Le montant : <strong>1 000 XRP</strong><br>
• Le destinataire : <span style="color:#8866ff">Bob</span><br>
• La condition : une date ou un cryptographic condition<br><br>
Les XRP quittent le compte d'Alice et entrent dans le coffre-fort.`,
    scene: "create",
  },
  {
    title: "Étape 2 — Verrouillage",
    body: `Les fonds sont maintenant <strong>verrouillés</strong> dans le ledger.<br><br>
• <span style="color:#ffaa00">Alice</span> ne peut plus les utiliser<br>
• <span style="color:#8866ff">Bob</span> ne peut pas encore les récupérer<br>
• Personne ne peut modifier le montant<br><br>
Le coffre-fort est <strong>scellé</strong> — seul le respect des conditions l'ouvrira.`,
    scene: "locked",
  },
  {
    title: "Étape 3 — Conditions remplies",
    body: `Quand la condition est remplie (date atteinte, condition crypto fournie), n'importe qui peut soumettre un <code>EscrowFinish</code>.<br><br>
En pratique, c'est souvent <span style="color:#8866ff">Bob</span> qui le fait pour récupérer ses fonds.<br><br>
Le ledger vérifie automatiquement que tout est conforme.`,
    scene: "finish",
  },
  {
    title: "Étape 4 — Libération",
    body: `Le coffre-fort s'ouvre ! Les <strong>1 000 XRP</strong> sont transférés du escrow vers le compte de <span style="color:#8866ff">Bob</span>.<br><br>
La transaction est <strong>irréversible</strong> et enregistrée à jamais dans le ledger.<br><br>
Aucun intermédiaire n'a été nécessaire. 🔒 → 🔓`,
    scene: "release",
  },
  {
    title: "Et si ça échoue ?",
    body: `Si la condition n'est jamais remplie ou si un <strong>délai d'expiration</strong> (<code>CancelAfter</code>) est atteint :<br><br>
• Une transaction <code>EscrowCancel</code> peut être soumise<br>
• Les XRP retournent à <span style="color:#ffaa00">Alice</span><br>
• Le coffre-fort est détruit<br><br>
C'est la protection ultime : personne ne perd ses fonds.`,
    scene: "cancel",
  },
  {
    title: "Résumé",
    body: `<strong>L'Escrow XRPL en bref :</strong><br><br>
1. <span style="color:#ffaa00">Alice</span> crée un escrow → les XRP entrent dans le coffre<br>
2. Le coffre est scellé → personne ne peut toucher les fonds<br>
3. Condition remplie → <span style="color:#8866ff">Bob</span> libère les XRP<br>
4. Condition échouée → les XRP retournent à Alice<br><br>
<strong>Trustless, automatique, sécurisé.</strong>`,
    scene: "summary",
  },
];

/* ═══════════════════════════════════════════════════════════════════════════
   COURSE VIEW CLASS
   ═══════════════════════════════════════════════════════════════════════════ */
export class CourseEscrow {
  constructor(canvas, overlay) {
    this.canvas  = canvas;
    this.overlay = overlay;
    this.active  = false;
    this._animId = null;
    this._clock  = new THREE.Clock(false);
    this._step   = 0;
    this._objects = [];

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

    /* UI elements */
    this._slideEl     = document.getElementById("course-slide");
    this._titleEl     = document.getElementById("course-slide-title");
    this._bodyEl      = document.getElementById("course-slide-body");
    this._prevBtn     = document.getElementById("course-prev");
    this._nextBtn     = document.getElementById("course-next");
    this._progressEl  = document.getElementById("course-progress");
    this._closeBtn    = document.getElementById("course-close-btn");
    this._counterEl   = document.getElementById("course-counter");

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
    this._prevBtn?.addEventListener("click", () => this._go(-1));
    this._nextBtn?.addEventListener("click", () => this._go(1));
    this._closeBtn?.addEventListener("click", () => this.close());

    /* Keyboard nav */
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
    if (this._nextBtn) this._nextBtn.textContent = this._step === SLIDES.length - 1 ? "Fin" : "Suivant ▸";
    if (this._counterEl) this._counterEl.textContent = `${this._step + 1} / ${SLIDES.length}`;

    /* Progress bar */
    if (this._progressEl) {
      this._progressEl.style.width = `${((this._step + 1) / SLIDES.length) * 100}%`;
    }
  }

  /* ═════════════════════════════════════════════════════════════════════════
     3D SCENE BUILDING
     ═════════════════════════════════════════════════════════════════════════ */
  _buildScene() {
    this._teardown();

    /* Ground grid — same as city */
    const gridGeo = new THREE.PlaneGeometry(400, 400);
    this._gridMat = new THREE.ShaderMaterial({
      uniforms: { uFull: { value: 15.5 }, uReveal: { value: 0 } },
      vertexShader: GRID_V, fragmentShader: GRID_F,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const ground = new THREE.Mesh(gridGeo, this._gridMat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(this._tag(ground));

    /* Lights — same as city */
    const amb = new THREE.AmbientLight(0x121220, 0.5);
    this.scene.add(this._tag(amb));
    const dir = new THREE.DirectionalLight(0x334466, 0.35);
    dir.position.set(50, 100, 30);
    this.scene.add(this._tag(dir));

    /* Stars */
    this._addStars();

    /* ── Background buildings — small city ambiance ────────────────────── */
    this._buildBackgroundCity();

    /* ── Vault (Escrow) — center piece ─────────────────────────────────── */
    this._vault = this._buildVault(0, 0, 0);
    this.scene.add(this._vault.group);

    /* ── Buyer figure (Alice) — left ───────────────────────────────────── */
    this._buyer = this._buildFigure(-40, 0, 0, ORANGE, "ALICE");
    this.scene.add(this._buyer.group);

    /* ── Seller figure (Bob) — right ───────────────────────────────────── */
    this._seller = this._buildFigure(40, 0, 0, PURPLE, "BOB");
    this.scene.add(this._seller.group);

    /* ── XRP coins / money particles ───────────────────────────────────── */
    this._coins = [];
    this._coinGroup = new THREE.Group();
    this.scene.add(this._tag(this._coinGroup));

    /* Camera initial position */
    this.controls.target.set(0, 15, 0);
    this.camera.position.set(0, 60, 100);
    this.controls.update();

    /* Dive animation */
    this._dive = {
      active: true, t: 0,
      from: new THREE.Vector3(0, 120, 160),
      to: new THREE.Vector3(45, 40, 70),
      look: new THREE.Vector3(0, 15, 0),
    };
    this.camera.position.copy(this._dive.from);
    this.camera.lookAt(this._dive.look);
    this.controls.enabled = false;

    /* Animation state */
    this._animState = {
      vaultSeal: 1,        // 1 = sealed, 0 = open
      vaultGlow: 0.04,
      buyerGlow: 0.04,
      sellerGlow: 0.04,
      coinPhase: "none",   // none | toVault | inVault | toSeller | toBuyer
      coinProgress: 0,
    };
  }

  /* ── Background city buildings — ambiance ────────────────────────────── */
  _buildBackgroundCity() {
    const positions = [];
    for (let i = 0; i < 60; i++) {
      let x, z;
      do {
        x = (Math.random() - 0.5) * 300;
        z = (Math.random() - 0.5) * 300;
      } while (Math.abs(x) < 55 && Math.abs(z) < 35);
      positions.push({ x, z });
    }

    for (const p of positions) {
      const h = 8 + Math.random() * 55;
      const w = 5 + Math.random() * 8;
      const d = 5 + Math.random() * 8;
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate(0, h / 2, 0);

      const color = [CYAN, MAGENTA, GREEN, ORANGE, PURPLE][Math.floor(Math.random() * 5)];
      const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: DARK_BASE, emissive: color, emissiveIntensity: 0.03,
        metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.85,
      }));
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo, 15),
        new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(0.3), transparent: true, opacity: 0.5 }),
      );
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.add(body); g.add(wire);
      this.scene.add(this._tag(g));
    }
  }

  /* ── Vault (coffre-fort) ─────────────────────────────────────────────── */
  _buildVault(x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this._tag(group);

    /* Main vault body */
    const bodyGeo = new THREE.BoxGeometry(18, 20, 14);
    bodyGeo.translate(0, 10, 0);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a12, emissive: MAGENTA, emissiveIntensity: 0.04,
      metalness: 0.8, roughness: 0.35, transparent: true, opacity: 0.92,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    /* Wireframe */
    const wireGeo = new THREE.EdgesGeometry(bodyGeo, 15);
    const wireMat = new THREE.LineBasicMaterial({ color: MAGENTA.clone().multiplyScalar(0.5), transparent: true, opacity: 0.8 });
    group.add(new THREE.LineSegments(wireGeo, wireMat));

    /* Vault door (front face) */
    const doorGeo = new THREE.BoxGeometry(14, 16, 0.5);
    doorGeo.translate(0, 10, 7.3);
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x0c0c18, emissive: MAGENTA, emissiveIntensity: 0.08,
      metalness: 0.9, roughness: 0.25, transparent: true, opacity: 0.95,
    });
    const door = new THREE.Mesh(doorGeo, doorMat);
    group.add(door);

    /* Door wireframe */
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(doorGeo, 15),
      new THREE.LineBasicMaterial({ color: MAGENTA.clone().multiplyScalar(0.7), transparent: true, opacity: 0.9 }),
    ));

    /* Lock indicator — circular ring on door */
    const lockGeo = new THREE.TorusGeometry(3, 0.4, 8, 24);
    lockGeo.translate(0, 11, 7.6);
    const lockMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a12, emissive: MAGENTA, emissiveIntensity: 0.3,
      metalness: 0.9, roughness: 0.2,
    });
    const lock = new THREE.Mesh(lockGeo, lockMat);
    group.add(lock);

    /* Seal bars — horizontal bars across the door */
    for (let i = 0; i < 3; i++) {
      const barGeo = new THREE.BoxGeometry(16, 0.6, 0.6);
      barGeo.translate(0, 5 + i * 5, 7.6);
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a12, emissive: CYAN, emissiveIntensity: 0.15,
        metalness: 0.9, roughness: 0.2,
      });
      group.add(new THREE.Mesh(barGeo, barMat));
    }

    /* Pedestal */
    const pedGeo = new THREE.BoxGeometry(24, 2, 20);
    pedGeo.translate(0, 1, 0);
    const pedMat = new THREE.MeshStandardMaterial({
      color: DARK_BASE, emissive: CYAN, emissiveIntensity: 0.02,
      metalness: 0.7, roughness: 0.45, transparent: true, opacity: 0.9,
    });
    group.add(new THREE.Mesh(pedGeo, pedMat));
    group.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(pedGeo, 15),
      new THREE.LineBasicMaterial({ color: CYAN.clone().multiplyScalar(0.3) }),
    ));

    /* "ESCROW" label — floating text above vault */
    const labelGeo = new THREE.BoxGeometry(12, 1.5, 0.2);
    labelGeo.translate(0, 24, 7);
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: MAGENTA, emissiveIntensity: 0.5,
      metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.8,
    });
    group.add(new THREE.Mesh(labelGeo, labelMat));

    return { group, body, bodyMat, door, doorMat, lock, lockMat };
  }

  /* ── Figure (person) ─────────────────────────────────────────────────── */
  _buildFigure(x, y, z, color, label) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this._tag(group);

    /* Body — tall building style */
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

    /* Head — sphere-ish */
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

    /* Label bar above head */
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

  /* ═════════════════════════════════════════════════════════════════════════
     SCENE TRANSITIONS — sync 3D with slides
     ═════════════════════════════════════════════════════════════════════════ */
  _transitionScene() {
    const s = SLIDES[this._step].scene;
    const st = this._animState;

    /* Clear coins */
    this._clearCoins();

    switch (s) {
      case "intro":
        st.vaultGlow = 0.04;
        st.buyerGlow = 0.04;
        st.sellerGlow = 0.04;
        st.vaultSeal = 1;
        st.coinPhase = "none";
        this._moveCameraTo(45, 40, 70, 0, 15, 0);
        break;

      case "why":
        st.vaultGlow = 0.12;
        st.buyerGlow = 0.04;
        st.sellerGlow = 0.04;
        st.vaultSeal = 1;
        st.coinPhase = "none";
        this._moveCameraTo(0, 35, 80, 0, 15, 0);
        break;

      case "actors":
        st.vaultGlow = 0.12;
        st.buyerGlow = 0.15;
        st.sellerGlow = 0.15;
        st.vaultSeal = 1;
        st.coinPhase = "none";
        this._moveCameraTo(0, 45, 90, 0, 12, 0);
        break;

      case "create":
        st.vaultGlow = 0.08;
        st.buyerGlow = 0.25;
        st.sellerGlow = 0.04;
        st.vaultSeal = 1;
        st.coinPhase = "toVault";
        st.coinProgress = 0;
        this._spawnCoins(-40, 0);
        this._moveCameraTo(20, 30, 60, -10, 12, 0);
        break;

      case "locked":
        st.vaultGlow = 0.3;
        st.buyerGlow = 0.06;
        st.sellerGlow = 0.06;
        st.vaultSeal = 1;
        st.coinPhase = "inVault";
        st.coinProgress = 0;
        this._spawnCoinsInVault();
        this._moveCameraTo(25, 25, 45, 0, 12, 0);
        break;

      case "finish":
        st.vaultGlow = 0.35;
        st.buyerGlow = 0.06;
        st.sellerGlow = 0.2;
        st.vaultSeal = 0.5;
        st.coinPhase = "inVault";
        this._spawnCoinsInVault();
        this._moveCameraTo(-15, 30, 55, 0, 15, 0);
        break;

      case "release":
        st.vaultGlow = 0.1;
        st.buyerGlow = 0.04;
        st.sellerGlow = 0.3;
        st.vaultSeal = 0;
        st.coinPhase = "toSeller";
        st.coinProgress = 0;
        this._spawnCoins(0, 40);
        this._moveCameraTo(-20, 30, 65, 10, 12, 0);
        break;

      case "cancel":
        st.vaultGlow = 0.05;
        st.buyerGlow = 0.25;
        st.sellerGlow = 0.04;
        st.vaultSeal = 0;
        st.coinPhase = "toBuyer";
        st.coinProgress = 0;
        this._spawnCoins(0, -40);
        this._moveCameraTo(20, 30, 65, -10, 12, 0);
        break;

      case "summary":
        st.vaultGlow = 0.15;
        st.buyerGlow = 0.12;
        st.sellerGlow = 0.12;
        st.vaultSeal = 1;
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

  _spawnCoinsInVault() {
    this._clearCoins();
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.OctahedronGeometry(1.2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x000000, emissive: GREEN, emissiveIntensity: 0.6,
        metalness: 0.8, roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 10,
        6 + Math.random() * 8,
        (Math.random() - 0.5) * 6,
      );
      this._tag(mesh);
      this._coinGroup.add(mesh);
      this._coins.push({ mesh, floating: true, baseY: mesh.position.y, offset: i * 0.5 });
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

    /* Vault glow animation */
    if (this._vault) {
      const targetGlow = st.vaultGlow;
      const cur = this._vault.bodyMat.emissiveIntensity;
      this._vault.bodyMat.emissiveIntensity += (targetGlow - cur) * dt * 3;
      this._vault.doorMat.emissiveIntensity += (targetGlow * 2 - this._vault.doorMat.emissiveIntensity) * dt * 3;
      this._vault.lockMat.emissiveIntensity = 0.3 + Math.sin(el * 2) * 0.15;

      /* Vault door seal animation */
      const doorTarget = st.vaultSeal * 7.3;
      const curZ = this._vault.door.position.z;
      this._vault.door.position.z += (doorTarget - curZ) * dt * 2;
      /* Rotate door open */
      const rotTarget = (1 - st.vaultSeal) * -Math.PI * 0.4;
      this._vault.door.rotation.y += (rotTarget - this._vault.door.rotation.y) * dt * 2;
    }

    /* Figure glow */
    if (this._buyer) {
      this._buyer.bodyMat.emissiveIntensity += (st.buyerGlow - this._buyer.bodyMat.emissiveIntensity) * dt * 3;
    }
    if (this._seller) {
      this._seller.bodyMat.emissiveIntensity += (st.sellerGlow - this._seller.bodyMat.emissiveIntensity) * dt * 3;
    }

    /* Coin animations */
    if (st.coinPhase === "toVault" || st.coinPhase === "toSeller" || st.coinPhase === "toBuyer") {
      st.coinProgress += dt * 0.5;
      for (const c of this._coins) {
        const p = Math.min(1, Math.max(0, st.coinProgress - c.offset));
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        c.mesh.position.x = c.fromX + (c.toX - c.fromX) * ease;
        c.mesh.position.y = c.fromY + (c.toY - c.fromY) * ease + Math.sin(ease * Math.PI) * 8;
        c.mesh.rotation.x = el * 2 + c.offset;
        c.mesh.rotation.z = el * 1.5;
      }
    } else if (st.coinPhase === "inVault") {
      for (const c of this._coins) {
        if (c.floating) {
          c.mesh.position.y = c.baseY + Math.sin(el * 1.5 + c.offset) * 1.5;
          c.mesh.rotation.x = el * 0.8 + c.offset;
          c.mesh.rotation.z = el * 0.5;
        }
      }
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
