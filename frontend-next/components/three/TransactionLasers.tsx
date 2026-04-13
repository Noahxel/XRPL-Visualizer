"use client";
import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TX_COLORS, DEFAULT_COLOR } from "@/lib/constants";

const LASER_LIFETIME = 1.8;
const MAX_LASERS = 80;
const ARC_SEGMENTS = 32;
const ARC_ALTITUDE = 1.04;
const TAIL_LENGTH = 0.35;

const laserVertexShader = `
  attribute float alpha;
  varying float vAlpha;
  void main() {
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const laserFragmentShader = `
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(color, vAlpha);
  }
`;

const _v1 = new THREE.Vector3();

function arcPoint(originNorm: THREE.Vector3, targetNorm: THREE.Vector3, t: number, altitude: number, out: THREE.Vector3) {
  const omega = Math.acos(Math.min(1, Math.max(-1, originNorm.dot(targetNorm))));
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
  const bulge = 1 + (altitude - 1) + Math.sin(t * Math.PI) * 0.06;
  out.multiplyScalar(bulge);
}

interface LaserData {
  mesh: THREE.Line;
  dot: THREE.Mesh;
  material: THREE.ShaderMaterial;
  dotMat: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
  originNorm: THREE.Vector3;
  targetNorm: THREE.Vector3;
  txRaw: unknown;
  isOwn: boolean;
  ownPulse: number;
  position: THREE.Vector3;
}

export interface TransactionLasersHandle {
  fire: (targetWorldPos: THREE.Vector3, txType: string, txRaw: unknown, isOwn?: boolean) => void;
  getHoveredLaser: (raycaster: THREE.Raycaster) => { txRaw: unknown; position: THREE.Vector3 } | null;
}

interface TransactionLasersProps {
  handleRef: React.MutableRefObject<TransactionLasersHandle | null>;
  headWorldPosRef: React.MutableRefObject<THREE.Vector3>;
}

export default function TransactionLasers({ handleRef, headWorldPosRef }: TransactionLasersProps) {
  const groupRef = useRef<THREE.Group>(null);
  const poolRef = useRef<LaserData[]>([]);
  const activeRef = useRef<LaserData[]>([]);
  const initializedRef = useRef(false);

  // Initialize pool once
  if (!initializedRef.current && typeof window !== "undefined") {
    initializedRef.current = true;
    for (let i = 0; i < MAX_LASERS; i++) {
      const positions = new Float32Array(ARC_SEGMENTS * 3);
      const alphas = new Float32Array(ARC_SEGMENTS);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));
      geometry.setDrawRange(0, 0);

      const material = new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(0xffffff) } },
        vertexShader: laserVertexShader,
        fragmentShader: laserFragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const mesh = new THREE.Line(geometry, material);
      mesh.visible = false;

      const dotGeom = new THREE.SphereGeometry(0.006, 6, 6);
      const dotMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
      });
      const dot = new THREE.Mesh(dotGeom, dotMat);
      dot.visible = false;

      poolRef.current.push({
        mesh, dot, material, dotMat,
        age: 0, lifetime: LASER_LIFETIME,
        originNorm: new THREE.Vector3(),
        targetNorm: new THREE.Vector3(),
        txRaw: null, isOwn: false, ownPulse: 0,
        position: new THREE.Vector3(),
      });
    }
  }

  // Expose handle
  if (handleRef) {
    handleRef.current = {
      fire: (targetWorldPos, txType, txRaw, isOwn = false) => {
        const laser = poolRef.current.pop();
        if (!laser) return;

        const color = TX_COLORS[txType] || DEFAULT_COLOR;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        laser.originNorm.set(
          Math.sin(phi) * Math.cos(theta),
          Math.sin(phi) * Math.sin(theta),
          Math.cos(phi)
        ).normalize();

        laser.targetNorm.copy(targetWorldPos).normalize();
        laser.age = 0;
        laser.lifetime = LASER_LIFETIME;
        laser.txRaw = txRaw;
        laser.isOwn = isOwn;
        laser.ownPulse = 0;

        if (isOwn) {
          laser.material.uniforms.color.value.set(0xff00ff);
          laser.dotMat.color.set(0xffffff);
          laser.lifetime = LASER_LIFETIME * 1.4;
        } else {
          laser.material.uniforms.color.value.copy(color);
          laser.dotMat.color.copy(color);
        }
        laser.mesh.visible = true;
        laser.dot.visible = true;
        laser.mesh.geometry.setDrawRange(0, 0);

        // Add to scene
        const group = groupRef.current;
        if (group) {
          group.add(laser.mesh);
          group.add(laser.dot);
        }

        activeRef.current.push(laser);
      },

      getHoveredLaser: (raycaster) => {
        let best: LaserData | null = null;
        let bestDist = 0.08;
        for (const laser of activeRef.current) {
          if (!laser.dot.visible) continue;
          const d = raycaster.ray.distanceToPoint(laser.position);
          if (d < bestDist) { bestDist = d; best = laser; }
        }
        return best ? { txRaw: best.txRaw, position: best.position.clone() } : null;
      },
    };
  }

  useFrame((_, delta) => {
    const liveTarget = headWorldPosRef.current;

    for (let i = activeRef.current.length - 1; i >= 0; i--) {
      const laser = activeRef.current[i];
      laser.age += delta;
      const t = laser.age / laser.lifetime;

      if (liveTarget) laser.targetNorm.copy(liveTarget).normalize();

      if (t >= 1) {
        laser.mesh.visible = false;
        laser.dot.visible = false;
        const group = groupRef.current;
        if (group) {
          group.remove(laser.mesh);
          group.remove(laser.dot);
        }
        poolRef.current.push(laser);
        activeRef.current.splice(i, 1);
        continue;
      }

      const posAttr = laser.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const alphaAttr = laser.mesh.geometry.getAttribute("alpha") as THREE.BufferAttribute;

      const headT = Math.min(t / 0.7, 1);
      const tailT = Math.max(0, headT - TAIL_LENGTH);
      const globalFade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;

      let count = 0;
      for (let s = 0; s < ARC_SEGMENTS; s++) {
        const segT = s / (ARC_SEGMENTS - 1);
        const arcT = tailT + segT * (headT - tailT);
        arcPoint(laser.originNorm, laser.targetNorm, arcT, ARC_ALTITUDE, _v1);
        posAttr.setXYZ(s, _v1.x, _v1.y, _v1.z);
        alphaAttr.setX(s, segT * segT * globalFade);
        count++;
      }

      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      laser.mesh.geometry.setDrawRange(0, count);

      arcPoint(laser.originNorm, laser.targetNorm, headT, ARC_ALTITUDE, _v1);
      laser.dot.position.copy(_v1);
      laser.position.copy(_v1);
      laser.dot.visible = globalFade > 0.1;
      laser.dotMat.opacity = globalFade;

      if (laser.isOwn) {
        laser.ownPulse += delta * 8;
        const pulse = 0.7 + 0.3 * Math.sin(laser.ownPulse);
        const dotPulse = 1.2 + 0.6 * Math.sin(laser.ownPulse * 1.3);
        laser.dot.scale.setScalar(dotPulse);
        laser.material.uniforms.color.value.setRGB(1, pulse * 0.3, 1);
        laser.dotMat.color.setRGB(1, pulse, 1);
      }
    }
  });

  return <group ref={groupRef} />;
}
