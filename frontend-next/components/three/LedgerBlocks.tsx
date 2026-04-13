"use client";
import { useRef, useMemo, useCallback } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RING_RADIUS } from "@/lib/constants";
import { TX_COLORS, DEFAULT_COLOR } from "@/lib/constants";
import type { StoredTx, BlockData } from "@/lib/types";
import type { BlockchainRingHandle } from "./BlockchainRing";

const BLOCK_SIZE = 0.018;
const MAX_BLOCKS = 200;

const _boxGeom = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);

interface BlockEntry {
  mesh: THREE.Mesh;
  edges: THREE.LineSegments;
  data: BlockData;
  angle: number;
  progress: number;
  age: number;
}

export interface LedgerBlocksHandle {
  createBlock: (ledgerData: { ledger_index: number; txn_count?: number; close_time?: number; ledger_time?: number }, headAngle: number, headProgress: number, txs: StoredTx[]) => BlockData;
  getClickedBlock: (raycaster: THREE.Raycaster) => BlockData | null;
}

interface LedgerBlocksProps {
  earthRef: React.RefObject<THREE.Group | null>;
  ringHandleRef: React.MutableRefObject<BlockchainRingHandle | null>;
  handleRef: React.MutableRefObject<LedgerBlocksHandle | null>;
}

export default function LedgerBlocks({ earthRef, ringHandleRef, handleRef }: LedgerBlocksProps) {
  const blocksRef = useRef<BlockEntry[]>([]);

  const edgeMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: 0x00ffcc,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
  }), []);

  if (handleRef) {
    handleRef.current = {
      createBlock: (ledgerData, headAngle, headProgress, txs) => {
        const earth = earthRef.current;
        if (!earth) return { ledger_index: 0, txn_count: 0, close_time: 0, transactions: [], dominantType: "Payment" };

        const typeCounts: Record<string, number> = {};
        for (const tx of txs) typeCounts[tx.type] = (typeCounts[tx.type] || 0) + 1;
        let dominantType = "Payment", maxCount = 0;
        for (const [type, count] of Object.entries(typeCounts)) {
          if (count > maxCount) { dominantType = type; maxCount = count; }
        }
        const color = TX_COLORS[dominantType] || DEFAULT_COLOR;

        const material = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(_boxGeom, material);
        mesh.position.set(
          Math.cos(headAngle) * RING_RADIUS,
          0,
          Math.sin(headAngle) * RING_RADIUS
        );
        mesh.lookAt(0, 0, 0);
        earth.add(mesh);

        const edgesGeom = new THREE.EdgesGeometry(_boxGeom);
        const edges = new THREE.LineSegments(edgesGeom, edgeMaterial.clone());
        mesh.add(edges);

        const blockData: BlockData = {
          ledger_index: ledgerData.ledger_index,
          txn_count: ledgerData.txn_count ?? txs.length,
          close_time: ledgerData.close_time || (ledgerData as any).ledger_time || Date.now(),
          transactions: txs,
          dominantType,
        };

        const entry: BlockEntry = {
          mesh, edges, data: blockData,
          angle: headAngle,
          progress: headProgress,
          age: 0,
        };
        blocksRef.current.push(entry);

        while (blocksRef.current.length > MAX_BLOCKS) {
          const old = blocksRef.current.shift()!;
          earth.remove(old.mesh);
          (old.mesh.material as THREE.Material)?.dispose();
          (old.edges.material as THREE.Material)?.dispose();
          old.edges.geometry?.dispose();
        }

        return blockData;
      },

      getClickedBlock: (raycaster) => {
        const meshes = blocksRef.current.map(b => b.mesh);
        const intersects = raycaster.intersectObjects(meshes, false);
        if (intersects.length > 0) {
          const hit = intersects[0].object;
          const block = blocksRef.current.find(b => b.mesh === hit);
          return block ? block.data : null;
        }
        return null;
      },
    };
  }

  useFrame((_, delta) => {
    const ring = ringHandleRef.current;
    if (!ring) return;
    const earth = earthRef.current;
    if (!earth) return;

    for (let i = blocksRef.current.length - 1; i >= 0; i--) {
      const block = blocksRef.current[i];
      block.age += delta;

      const opacity = ring.getBlockOpacity(block.progress);

      if (opacity <= 0.001) {
        earth.remove(block.mesh);
        (block.mesh.material as THREE.MeshBasicMaterial).dispose();
        (block.edges.material as THREE.LineBasicMaterial).dispose();
        block.edges.geometry.dispose();
        blocksRef.current.splice(i, 1);
        continue;
      }

      (block.mesh.material as THREE.MeshBasicMaterial).opacity = opacity * 0.7;
      (block.edges.material as THREE.LineBasicMaterial).opacity = opacity * 0.6;

      const hover = Math.sin(block.age * 1.5) * 0.002;
      block.mesh.position.y = hover;

      if (block.age < 0.5) {
        const s = 0.5 + block.age * 1.0;
        block.mesh.scale.setScalar(Math.min(s, 1));
      }
    }
  });

  return null;
}
