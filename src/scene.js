import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BlockchainRing } from "./blockchain-ring.js";
import { TransactionLasers } from "./tx-lasers.js";
import { LedgerBlocks } from "./ledger-blocks.js";

export function createScene() {
  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  document.body.appendChild(renderer.domElement);

  // Scene
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  // Camera
  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  camera.position.set(0, 0.5, 8);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 1.5;
  controls.maxDistance = 10;
  controls.enablePan = false;

  // Camera follow state
  let cameraLocked = true;
  let cameraDistance = 3;
  const CAMERA_LERP = 2.5; // smoothing speed
  const _targetCamPos = new THREE.Vector3();

  // Only unlock on drag (pointer), not on zoom (wheel)
  renderer.domElement.addEventListener("pointerdown", () => {
    cameraLocked = false;
    document.getElementById("lock-btn").classList.add("visible");
  });

  // Track zoom while locked
  renderer.domElement.addEventListener("wheel", () => {
    // Let OrbitControls handle the zoom, just read back the distance next frame
  });

  function lockCamera() {
    cameraLocked = true;
    document.getElementById("lock-btn").classList.remove("visible");
  }

  // Lighting - minimal, let the shader do the work
  const ambientLight = new THREE.AmbientLight(0x111111, 0.5);
  scene.add(ambientLight);

  // Earth - night/dark NASA style
  const textureLoader = new THREE.TextureLoader();
  const earthGeometry = new THREE.SphereGeometry(1, 64, 64);

  const nightTexture = textureLoader.load("/textures/earth_nightmap.jpg");
  nightTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  nightTexture.minFilter = THREE.LinearMipmapLinearFilter;
  nightTexture.magFilter = THREE.LinearFilter;
  nightTexture.generateMipmaps = true;

  const earthMaterial = new THREE.ShaderMaterial({
    uniforms: {
      nightMap: { value: nightTexture },
      glowColor: { value: new THREE.Color(0x00aacc) },
      glowIntensity: { value: 0.08 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D nightMap;
      uniform vec3 glowColor;
      uniform float glowIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        // ── Adaptive unsharp-mask sharpening ──────────────────────────
        vec2 dx = dFdx(vUv) * 0.5;
        vec2 dy = dFdy(vUv) * 0.5;
        vec4 c0 = texture2D(nightMap, vUv);
        vec4 blur = ( texture2D(nightMap, vUv + dx)
                    + texture2D(nightMap, vUv - dx)
                    + texture2D(nightMap, vUv + dy)
                    + texture2D(nightMap, vUv - dy) ) * 0.25;
        vec4 sharp = clamp(c0 + (c0 - blur) * 1.8, 0.0, 1.0);

        // City lights: warm orange-yellow tint (like real sodium lamps)
        float lum = dot(sharp.rgb, vec3(0.299, 0.587, 0.114));
        vec3 warmLights = sharp.rgb * vec3(1.15, 1.05, 0.75);
        // Boost bright clusters more than dim ones (gamma-like response)
        vec3 lights = warmLights * pow(lum + 0.001, 0.5) * 3.2;

        // Deep space-black base with very faint deep blue for oceans
        vec3 base = vec3(0.004, 0.006, 0.012);

        // Atmospheric rim — soft blue-cyan halo on the limb
        vec3 viewDir = normalize(-vPosition);
        float facing = max(dot(viewDir, vNormal), 0.0);
        float rim = pow(1.0 - facing, 4.0);
        vec3 rimColor = vec3(0.05, 0.25, 0.55) * rim * 0.6;

        // Thin inner atmosphere haze (slightly brighter, narrower)
        float innerRim = pow(1.0 - facing, 8.0) * 0.4;
        rimColor += vec3(0.1, 0.4, 0.8) * innerRim;

        vec3 finalColor = base + lights + rimColor;
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });

  const earth = new THREE.Mesh(earthGeometry, earthMaterial);
  scene.add(earth);

  // Blockchain equatorial ring — child of earth so it rotates together
  const blockchainRing = new BlockchainRing(earth);

  // Transaction lasers — fire from Earth surface to the ring head
  const txLasers = new TransactionLasers(scene, earth);
  txLasers.headWorldPosRef = blockchainRing.headWorldPos; // live reference

  // Ledger blocks — placed on the ring at each ledger close
  const ledgerBlocks = new LedgerBlocks(earth, scene, blockchainRing);

  // Raycaster for clicking blocks
  const raycaster = new THREE.Raycaster();
  raycaster.params.Points = { threshold: 0.02 };
  const mouse = new THREE.Vector2();
  let onBlockClick = null; // callback set from outside
  let onLaserClick = null; // callback set from outside
  let onLaserHover = null; // callback for hover over lasers

  renderer.domElement.addEventListener("mousemove", (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hit = txLasers.getClickedLaser(raycaster);
    if (onLaserHover) {
      if (hit) {
        // Project 3D position to screen coords
        const projected = hit.position.clone().project(camera);
        const screenX = (projected.x * 0.5 + 0.5) * window.innerWidth;
        const screenY = (-projected.y * 0.5 + 0.5) * window.innerHeight;
        onLaserHover(hit.txRaw, screenX, screenY);
      } else {
        onLaserHover(null);
      }
    }
  });

  renderer.domElement.addEventListener("click", (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const blockData = ledgerBlocks.getClickedBlock(raycaster);
    if (blockData && onBlockClick) {
      onBlockClick(blockData);
    }
  });

  // Atmosphere - thin subtle outline
  const atmosphereGeometry = new THREE.SphereGeometry(1.012, 64, 64);
  const atmosphereMaterial = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      void main() {
        vec3 viewDir = normalize(-vPosition);
        float fresnel = 1.0 - dot(viewDir, vNormal);
        float outline = pow(fresnel, 5.0) * 1.5;
        vec3 edgeColor = vec3(0.15, 0.5, 0.6);
        gl_FragColor = vec4(edgeColor, outline * 0.5);
      }
    `,
    transparent: true,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
  scene.add(atmosphere);

  // Stars
  const starsGeometry = new THREE.BufferGeometry();
  const starCount = 8000;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount * 3; i += 3) {
    const r = 50 + Math.random() * 200;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i] = r * Math.sin(phi) * Math.cos(theta);
    positions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i + 2] = r * Math.cos(phi);
  }
  starsGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3),
  );
  const starsMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.15,
    sizeAttenuation: true,
  });
  scene.add(new THREE.Points(starsGeometry, starsMaterial));

  // Resize
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Animation loop
  let paused = false;

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const rawDelta = clock.getDelta();

    const delta = paused ? 0 : rawDelta;

    // Earth always rotates gently
    earth.rotation.y += delta * 0.05;
    atmosphere.rotation.y += delta * 0.05;

    // Update blockchain ring drawing
    blockchainRing.update(delta);

    // Update transaction lasers
    txLasers.update(delta);

    // Update ledger blocks
    ledgerBlocks.update(delta);

    // Camera follow: position behind the head dot's actual world position
    if (cameraLocked) {
      // Read current distance so scroll-zoom is preserved
      cameraDistance = camera.position.length();
      cameraDistance = Math.max(
        controls.minDistance,
        Math.min(controls.maxDistance, cameraDistance),
      );

      const headPos = blockchainRing.headWorldPos;
      // Direction from center to head, normalized on XZ plane
      const dirX = headPos.x;
      const dirZ = headPos.z;
      const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
      // Camera sits behind the head (opposite direction from center), pulled back
      _targetCamPos.set(
        (dirX / len) * cameraDistance,
        0.15,
        (dirZ / len) * cameraDistance,
      );
      camera.position.lerp(_targetCamPos, 1 - Math.exp(-CAMERA_LERP * delta));
      controls.target.set(0, 0, 0);
    }

    controls.update();
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    renderer,
    earth,
    atmosphere,
    blockchainRing,
    txLasers,
    ledgerBlocks,
    controls,
    lockCamera,
    setCameraLocked: (v) => { cameraLocked = v; },
    animate,
    setPaused: (v) => {
      paused = v;
    },
    isPaused: () => paused,
    setOnBlockClick: (cb) => {
      onBlockClick = cb;
    },
    setOnLaserClick: (cb) => {
      onLaserClick = cb;
    },
    setOnLaserHover: (cb) => {
      onLaserHover = cb;
    },
  };
}
