"use client";
import { useRef, useMemo, useCallback, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RING_RADIUS } from "@/lib/constants";

const MAX_POINTS = 512;
const DRAW_SPEED = 0.08;
const VISIBLE_FRACTION = 0.8;
const VISIBLE_ANGLE = Math.PI * 2 * VISIBLE_FRACTION;
const FADE_ZONE = 0.2;

const ringVertexShader = `
  attribute float alpha;
  varying float vAlpha;
  void main() {
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ringFragmentShader = `
  uniform vec3 baseColor;
  uniform vec3 headColor;
  varying float vAlpha;
  void main() {
    vec3 col = mix(baseColor, headColor, vAlpha * vAlpha);
    gl_FragColor = vec4(col, vAlpha * 0.9);
  }
`;

const glowFragmentShader = `
  uniform vec3 baseColor;
  uniform vec3 headColor;
  varying float vAlpha;
  void main() {
    vec3 col = mix(baseColor, headColor, vAlpha * vAlpha);
    gl_FragColor = vec4(col, vAlpha * 0.25);
  }
`;

export interface BlockchainRingHandle {
  progress: number;
  headWorldPos: THREE.Vector3;
  getHeadAngle: () => number;
  getBlockOpacity: (blockProgress: number) => number;
}

interface BlockchainRingProps {
  parentRef: React.RefObject<THREE.Group | null>;
  handleRef: React.MutableRefObject<BlockchainRingHandle | null>;
}

export default function BlockchainRing({ parentRef, handleRef }: BlockchainRingProps) {
  const progressRef = useRef(0);
  const headWorldPosRef = useRef(new THREE.Vector3());

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3));
    g.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(MAX_POINTS), 1));
    g.setDrawRange(0, 0);
    return g;
  }, []);

  const ringMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      baseColor: { value: new THREE.Color(0x00aacc) },
      headColor: { value: new THREE.Color(0x66ffee) },
    },
    vertexShader: ringVertexShader,
    fragmentShader: ringFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), []);

  const glowMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      baseColor: { value: new THREE.Color(0x00aacc) },
      headColor: { value: new THREE.Color(0x66ffee) },
    },
    vertexShader: ringVertexShader,
    fragmentShader: glowFragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), []);

  const getBlockOpacity = useCallback((blockProgress: number) => {
    const progress = progressRef.current;
    const tailProgress = progress - Math.min(progress, VISIBLE_ANGLE);
    const distFromTail = blockProgress - tailProgress;
    const visibleAngle = Math.min(progress, VISIBLE_ANGLE);
    if (visibleAngle < 0.01) return 0;
    if (distFromTail < 0) return 0;
    const t = distFromTail / visibleAngle;
    if (t > 1.05) return 0;
    if (t < FADE_ZONE) {
      const f = t / FADE_ZONE;
      return f * f * f;
    }
    return 1.0;
  }, []);

  // Expose handle
  if (handleRef) {
    handleRef.current = {
      get progress() { return progressRef.current; },
      headWorldPos: headWorldPosRef.current,
      getHeadAngle: () => progressRef.current % (Math.PI * 2),
      getBlockOpacity,
    };
  }

  // Create Three.js objects imperatively (avoids JSX <line> / SVG conflict)
  const lineObj = useMemo(() => new THREE.Line(geom, ringMat), [geom, ringMat]);
  const glowObj = useMemo(() => {
    const l = new THREE.Line(geom, glowMat);
    l.scale.setScalar(1.005);
    return l;
  }, [geom, glowMat]);
  const dotObj = useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0x00ffcc,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
      })
    );
    return m;
  }, []);

  // Attach to parent earth group
  useEffect(() => {
    const parent = parentRef?.current;
    if (!parent) return;
    parent.add(lineObj, glowObj, dotObj);
    return () => {
      parent.remove(lineObj, glowObj, dotObj);
    };
  }, [parentRef, lineObj, glowObj, dotObj]);

  // Keep refs in sync for useFrame
  const lineRef = useRef(lineObj);
  lineRef.current = lineObj;
  const glowRef = useRef(glowObj);
  glowRef.current = glowObj;
  const dotRef = useRef(dotObj);
  dotRef.current = dotObj;

  useFrame((_, delta) => {
    progressRef.current += delta * DRAW_SPEED;
    const progress = progressRef.current;

    const posAttr = geom.getAttribute("position") as THREE.BufferAttribute;
    const alphaAttr = geom.getAttribute("alpha") as THREE.BufferAttribute;

    const headAngle = progress % (Math.PI * 2);
    const visibleAngle = Math.min(progress, VISIBLE_ANGLE);
    const pointCount = Math.max(2, Math.floor((visibleAngle / (Math.PI * 2)) * MAX_POINTS));

    for (let i = 0; i < pointCount; i++) {
      const t = i / (pointCount - 1);
      const angle = headAngle - visibleAngle + t * visibleAngle;
      posAttr.setXYZ(i, Math.cos(angle) * RING_RADIUS, 0, Math.sin(angle) * RING_RADIUS);
      let alpha: number;
      if (t < FADE_ZONE) {
        const f = t / FADE_ZONE;
        alpha = f * f * f;
      } else {
        alpha = 1.0;
      }
      alphaAttr.setX(i, alpha);
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    geom.setDrawRange(0, pointCount);

    // Head dot
    const dot = dotRef.current;
    if (dot) {
      dot.position.set(
        Math.cos(headAngle) * RING_RADIUS,
        0,
        Math.sin(headAngle) * RING_RADIUS
      );
      dot.getWorldPosition(headWorldPosRef.current);

      const pulse = 0.8 + Math.sin(Date.now() * 0.008) * 0.2;
      (dot.material as THREE.MeshBasicMaterial).opacity = pulse;
      dot.scale.setScalar(0.8 + pulse * 0.4);
    }
  });

  // This component adds objects imperatively to the parent group, no JSX children needed
  return null;
}
