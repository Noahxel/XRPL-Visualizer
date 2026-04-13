"use client";
import { useRef, useEffect, useCallback, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import Earth from "./Earth";
import BlockchainRing, { type BlockchainRingHandle } from "./BlockchainRing";
import TransactionLasers, { type TransactionLasersHandle } from "./TransactionLasers";
import LedgerBlocks, { type LedgerBlocksHandle } from "./LedgerBlocks";
import Stars from "./Stars";
import { useStore } from "@/stores/useStore";
import { parseTx } from "@/lib/xrpl-client";
import { passesTxFilter } from "@/stores/useStore";

/* ── Camera controller — follows the ring head when locked ── */
function CameraController() {
  const controlsRef = useRef<any>(null);
  const { camera } = useThree();
  const cameraLocked = useStore((s) => s.cameraLocked);
  const setCameraLocked = useStore((s) => s.setCameraLocked);
  const headWorldPos = useStore((s) => s.headWorldPos);
  const _targetCamPos = useRef(new THREE.Vector3());

  const CAMERA_LERP = 2.5;

  useFrame((_, delta) => {
    if (!cameraLocked || !controlsRef.current) return;

    const cameraDistance = Math.max(1.5, Math.min(10, camera.position.length()));
    const dirX = headWorldPos.x;
    const dirZ = headWorldPos.z;
    const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
    _targetCamPos.current.set(
      (dirX / len) * cameraDistance,
      0.15,
      (dirZ / len) * cameraDistance
    );
    camera.position.lerp(_targetCamPos.current, 1 - Math.exp(-CAMERA_LERP * delta));
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.05}
      minDistance={1.5}
      maxDistance={10}
      enablePan={false}
      onStart={() => {
        setCameraLocked(false);
      }}
    />
  );
}

/* ── Earth rotation when locked ── */
function EarthRotation({ earthRef }: { earthRef: React.RefObject<THREE.Group | null> }) {
  const cameraLocked = useStore((s) => s.cameraLocked);

  useFrame((_, delta) => {
    if (!cameraLocked || !earthRef.current) return;
    earthRef.current.rotation.y += delta * 0.05;
  });

  return null;
}

/* ── XRPL event bridge — connects XRPL client events to R3F components ── */
function XRPLBridge({
  ringHandleRef,
  lasersHandleRef,
  blocksHandleRef,
}: {
  ringHandleRef: React.MutableRefObject<BlockchainRingHandle | null>;
  lasersHandleRef: React.MutableRefObject<TransactionLasersHandle | null>;
  blocksHandleRef: React.MutableRefObject<LedgerBlocksHandle | null>;
}) {
  const xrplClient = useStore((s) => s.xrplClient);
  const interact = useStore((s) => s.interact);
  const setConnected = useStore((s) => s.setConnected);
  const setLedgerIndex = useStore((s) => s.setLedgerIndex);
  const setTxCount = useStore((s) => s.setTxCount);
  const addPendingTx = useStore((s) => s.addPendingTx);
  const snapshotPending = useStore((s) => s.snapshotPending);
  const filters = useStore((s) => s.filters);

  useEffect(() => {
    const onConnected = () => setConnected(true);
    const onDisconnected = () => setConnected(false);

    const onLedger = (ledger: any) => {
      setLedgerIndex(ledger.ledger_index);
      setTxCount(ledger.txn_count != null ? `TX: ${ledger.txn_count}` : "TX: --");

      if (ledger.txn_count == null) return;

      const pendingSnapshot = snapshotPending();
      setTimeout(() => {
        const ring = ringHandleRef.current;
        const blocks = blocksHandleRef.current;
        if (!ring || !blocks) return;
        blocks.createBlock(ledger, ring.getHeadAngle(), ring.progress, pendingSnapshot);
      }, 2200);
    };

    const onTransaction = (tx: any) => {
      const inner = tx.tx_json || tx.transaction || tx;
      const txType = inner.TransactionType || "Payment";
      const isOwn = interact.isOwnTx(tx);
      const ownTag = interact.getOwnTag(tx);
      const storedTx = parseTx(tx, ownTag);

      // FIX (P1): Store ALL transactions regardless of filter
      addPendingTx(storedTx);

      // Only fire laser if passes display filter
      if (passesTxFilter(filters, tx)) {
        const ring = ringHandleRef.current;
        const lasers = lasersHandleRef.current;
        if (ring && lasers) {
          lasers.fire(ring.headWorldPos, txType, tx, isOwn);
        }
      }
    };

    xrplClient.on("connected", onConnected);
    xrplClient.on("disconnected", onDisconnected);
    xrplClient.on("ledger", onLedger);
    xrplClient.on("transaction", onTransaction);

    xrplClient.connect();

    return () => {
      xrplClient.off("connected", onConnected);
      xrplClient.off("disconnected", onDisconnected);
      xrplClient.off("ledger", onLedger);
      xrplClient.off("transaction", onTransaction);
      xrplClient.disconnect();
    };
  }, []);

  return null;
}

/* ── Raycaster for block clicks and laser hovers ── */
function Raycaster({
  blocksHandleRef,
  lasersHandleRef,
}: {
  blocksHandleRef: React.MutableRefObject<LedgerBlocksHandle | null>;
  lasersHandleRef: React.MutableRefObject<TransactionLasersHandle | null>;
}) {
  const { camera, gl } = useThree();
  const setBlockPanelData = useStore((s) => s.setBlockPanelData);
  const setTooltip = useStore((s) => s.setTooltip);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());

  useEffect(() => {
    const canvas = gl.domElement;

    const onMouseMove = (event: MouseEvent) => {
      mouseRef.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = -(event.clientY / window.innerHeight) * 2 + 1;
      raycasterRef.current.setFromCamera(mouseRef.current, camera);

      const lasers = lasersHandleRef.current;
      if (lasers) {
        const hit = lasers.getHoveredLaser(raycasterRef.current);
        if (hit) {
          const projected = hit.position.clone().project(camera);
          const screenX = (projected.x * 0.5 + 0.5) * window.innerWidth;
          const screenY = (-projected.y * 0.5 + 0.5) * window.innerHeight;
          setTooltip(hit.txRaw, { x: screenX, y: screenY });
        } else {
          setTooltip(null, null);
        }
      }
    };

    const onClick = (event: MouseEvent) => {
      mouseRef.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = -(event.clientY / window.innerHeight) * 2 + 1;
      raycasterRef.current.setFromCamera(mouseRef.current, camera);

      const blocks = blocksHandleRef.current;
      if (blocks) {
        const data = blocks.getClickedBlock(raycasterRef.current);
        if (data) setBlockPanelData(data);
      }
    };

    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("click", onClick);
    return () => {
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("click", onClick);
    };
  }, [camera, gl]);

  return null;
}

/* ── Head world pos sync to store ── */
function HeadPosSync({ ringHandleRef }: { ringHandleRef: React.MutableRefObject<BlockchainRingHandle | null> }) {
  const setHeadWorldPos = useStore((s) => s.setHeadWorldPos);

  useFrame(() => {
    const ring = ringHandleRef.current;
    if (ring) {
      setHeadWorldPos(ring.headWorldPos);
    }
  });

  return null;
}

/* ── Main scene content ── */
function SceneContent() {
  const earthRef = useRef<THREE.Group>(null);
  const ringHandleRef = useRef<BlockchainRingHandle | null>(null);
  const lasersHandleRef = useRef<TransactionLasersHandle | null>(null);
  const blocksHandleRef = useRef<LedgerBlocksHandle | null>(null);
  const headWorldPosRef = useRef(new THREE.Vector3());
  const paused = useStore((s) => s.paused);

  // Keep headWorldPosRef in sync with ring
  useFrame(() => {
    if (ringHandleRef.current) {
      headWorldPosRef.current.copy(ringHandleRef.current.headWorldPos);
    }
  });

  return (
    <>
      <ambientLight intensity={0.5} color={0x111111} />
      <CameraController />
      <Stars />

      <Suspense fallback={null}>
        <Earth groupRef={earthRef} />
      </Suspense>

      {earthRef.current && (
        <>
          <BlockchainRing parentRef={earthRef} handleRef={ringHandleRef} />
          <LedgerBlocks earthRef={earthRef} ringHandleRef={ringHandleRef} handleRef={blocksHandleRef} />
        </>
      )}

      <TransactionLasers handleRef={lasersHandleRef} headWorldPosRef={headWorldPosRef} />
      <EarthRotation earthRef={earthRef} />
      <HeadPosSync ringHandleRef={ringHandleRef} />
      <Raycaster blocksHandleRef={blocksHandleRef} lasersHandleRef={lasersHandleRef} />
      <XRPLBridge
        ringHandleRef={ringHandleRef}
        lasersHandleRef={lasersHandleRef}
        blocksHandleRef={blocksHandleRef}
      />
    </>
  );
}

export default function GlobeScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 3], fov: 45, near: 0.1, far: 1000 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.2,
      }}
      style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%" }}
    >
      <SceneContent />
    </Canvas>
  );
}
