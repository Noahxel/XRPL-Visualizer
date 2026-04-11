import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function createScene() {
  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
  camera.position.set(0, 0.5, 3);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 1.5;
  controls.maxDistance = 10;
  controls.enablePan = false;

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
        vec4 nightColor = texture2D(nightMap, vUv);
        // City lights - warm tones, boosted
        vec3 lights = nightColor.rgb * 2.2;
        // Very dark neutral base
        vec3 base = vec3(0.01, 0.012, 0.018);
        // Subtle edge rim
        vec3 viewDir = normalize(-vPosition);
        float rim = 1.0 - max(dot(viewDir, vNormal), 0.0);
        rim = pow(rim, 3.0);
        vec3 rimColor = glowColor * rim * glowIntensity;
        vec3 finalColor = base + lights + rimColor;
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });

  const earth = new THREE.Mesh(earthGeometry, earthMaterial);
  earth.rotation.z = (23.4 * Math.PI) / 180; // axial tilt
  scene.add(earth);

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
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    // Slow Earth rotation
    earth.rotation.y += delta * 0.05;
    atmosphere.rotation.y += delta * 0.05;

    controls.update();
    renderer.render(scene, camera);
  }

  return { scene, camera, renderer, earth, atmosphere, controls, animate };
}
