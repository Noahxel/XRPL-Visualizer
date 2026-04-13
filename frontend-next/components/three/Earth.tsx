"use client";
import { useRef, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";

const earthVertexShader = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const earthFragmentShader = `
  uniform sampler2D nightMap;
  uniform vec3 glowColor;
  uniform float glowIntensity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec4 nightColor = texture2D(nightMap, vUv);
    vec3 lights = nightColor.rgb * 2.2;
    vec3 base = vec3(0.01, 0.012, 0.018);
    vec3 viewDir = normalize(-vPosition);
    float rim = 1.0 - max(dot(viewDir, vNormal), 0.0);
    rim = pow(rim, 3.0);
    vec3 rimColor = glowColor * rim * glowIntensity;
    vec3 finalColor = base + lights + rimColor;
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const atmosphereVertexShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmosphereFragmentShader = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec3 viewDir = normalize(-vPosition);
    float fresnel = 1.0 - dot(viewDir, vNormal);
    float outline = pow(fresnel, 5.0) * 1.5;
    vec3 edgeColor = vec3(0.15, 0.5, 0.6);
    gl_FragColor = vec4(edgeColor, outline * 0.5);
  }
`;

interface EarthProps {
  groupRef: React.RefObject<THREE.Group | null>;
}

export default function Earth({ groupRef }: EarthProps) {
  const nightMap = useLoader(THREE.TextureLoader, "/textures/earth_nightmap.jpg");

  const earthUniforms = useMemo(() => ({
    nightMap: { value: nightMap },
    glowColor: { value: new THREE.Color(0x00aacc) },
    glowIntensity: { value: 0.08 },
  }), [nightMap]);

  const atmosphereUniforms = useMemo(() => ({}), []);

  return (
    <>
      <group ref={groupRef}>
        {/* Earth mesh */}
        <mesh>
          <sphereGeometry args={[1, 64, 64]} />
          <shaderMaterial
            uniforms={earthUniforms}
            vertexShader={earthVertexShader}
            fragmentShader={earthFragmentShader}
          />
        </mesh>
      </group>

      {/* Atmosphere */}
      <mesh>
        <sphereGeometry args={[1.012, 64, 64]} />
        <shaderMaterial
          vertexShader={atmosphereVertexShader}
          fragmentShader={atmosphereFragmentShader}
          transparent
          side={THREE.FrontSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
