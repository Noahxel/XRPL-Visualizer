import * as THREE from "three";
import { TX_COLORS, DEFAULT_COLOR } from "./tx-lasers.js";

const RING_RADIUS = 1.03;
const BLOCK_SIZE = 0.018;
const MAX_BLOCKS = 200;

const _boxGeom = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);

export class LedgerBlocks {
  constructor(earthMesh, scene, blockchainRing) {
    this.earth = earthMesh;
    this.scene = scene;
    this.ring = blockchainRing;
    this.blocks = []; // { mesh, data, angle }
    this.pendingTxs = [];

    // Shared edge material for the wireframe outline
    this.edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
    });
  }

  /** Accumulate a transaction for the current pending block */
  addTransaction(tx) {
    const r = tx.transaction || {};
    const meta = tx.meta || tx.metaData || {};
    const result = meta.TransactionResult || tx.engine_result || "";
    this.pendingTxs.push({
      type: r.TransactionType || "Unknown",
      hash: r.hash || r.Hash || tx.hash || "--",
      account: r.Account || "--",
      destination: r.Destination || "",
      amount: r.Amount || r.TakerGets || r.TakerPays || r.LimitAmount || r.SendMax || "--",
      fee: r.Fee || "--",
      result,
      success: result === "tesSUCCESS",
      raw: {
        transaction: r,
        meta,
        engine_result: tx.engine_result,
        engine_result_code: tx.engine_result_code,
        engine_result_message: tx.engine_result_message,
        validated: tx.validated,
        ledger_index: tx.ledger_index,
        ledger_hash: tx.ledger_hash,
      },
    });
  }

  /** Snapshot and clear pending txs (called at ledger close, before delay) */
  snapshotPending() {
    return this.pendingTxs.splice(0);
  }

  /** Called after laser travel delay — place a block at the current ring head position */
  createBlock(ledgerData, headAngle, headProgress, txs) {
    if (!txs) txs = this.pendingTxs.splice(0);

    // Determine block color from dominant tx type
    const typeCounts = {};
    for (const tx of txs) {
      typeCounts[tx.type] = (typeCounts[tx.type] || 0) + 1;
    }
    let dominantType = "Payment";
    let maxCount = 0;
    for (const [type, count] of Object.entries(typeCounts)) {
      if (count > maxCount) {
        dominantType = type;
        maxCount = count;
      }
    }
    const color = TX_COLORS[dominantType] || DEFAULT_COLOR;

    // Create block mesh — child of earth so it rotates with it
    const material = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(_boxGeom, material);

    // Position on the ring at head angle
    const angle = headAngle;
    mesh.position.set(
      Math.cos(angle) * RING_RADIUS,
      0,
      Math.sin(angle) * RING_RADIUS,
    );
    // Face outward
    mesh.lookAt(0, 0, 0);

    this.earth.add(mesh);

    // Wireframe edges
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(_boxGeom),
      this.edgeMaterial.clone(),
    );
    mesh.add(edges);

    const blockData = {
      ledger_index: ledgerData.ledger_index,
      txn_count: ledgerData.txn_count ?? txs.length,
      close_time: ledgerData.ledger_time || ledgerData.close_time || Date.now(),
      transactions: txs,
      dominantType,
    };

    this.blocks.push({
      mesh,
      data: blockData,
      age: 0,
      angle: angle,
      progress: headProgress,
    });

    // Remove oldest blocks if over limit
    while (this.blocks.length > MAX_BLOCKS) {
      const old = this.blocks.shift();
      this.earth.remove(old.mesh);
      old.mesh.material?.dispose();
    }

    return { mesh, data: blockData };
  }

  /** Animate blocks — fade with the ring tail */
  update(delta) {
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const block = this.blocks[i];
      block.age += delta;

      // Use absolute progress to determine opacity
      const opacity = this.ring.getBlockOpacity(block.progress);

      if (opacity <= 0.001) {
        // Block has been consumed by the tail — remove it
        this.earth.remove(block.mesh);
        block.mesh.material?.dispose();
        this.blocks.splice(i, 1);
        continue;
      }

      // Apply opacity to mesh and its edge wireframe
      block.mesh.material.opacity = opacity * 0.7;
      const edges = block.mesh.children[0];
      if (edges) {
        edges.material.opacity = opacity * 0.6;
      }

      // Gentle hover
      const hover = Math.sin(block.age * 1.5) * 0.002;
      block.mesh.position.y = hover;

      // Scale pulse on creation
      if (block.age < 0.5) {
        const s = 0.5 + block.age * 1.0;
        block.mesh.scale.setScalar(Math.min(s, 1));
      }
    }
  }

  /** Raycast — returns block data if a block mesh is hit */
  getClickedBlock(raycaster) {
    const meshes = this.blocks.map((b) => b.mesh);
    const intersects = raycaster.intersectObjects(meshes, false);
    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const block = this.blocks.find((b) => b.mesh === hit);
      return block ? block.data : null;
    }
    return null;
  }
}
