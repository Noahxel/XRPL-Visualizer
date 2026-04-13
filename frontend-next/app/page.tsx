"use client";
import dynamic from "next/dynamic";
import StatusBar from "@/components/ui/StatusBar";
import FilterPanel from "@/components/ui/FilterPanel";
import BlockPanel from "@/components/ui/BlockPanel";
import TxTooltip from "@/components/ui/TxTooltip";
import HistoryModal from "@/components/ui/HistoryModal";
import InteractPanel from "@/components/ui/InteractPanel";
import LandingPage from "@/components/ui/LandingPage";
import CityOverlay from "@/components/ui/CityOverlay";

// Dynamic import for GlobeScene (uses Three.js, must be client-only/no SSR)
const GlobeScene = dynamic(() => import("@/components/three/GlobeScene"), {
  ssr: false,
  loading: () => <div className="loading-screen">Loading 3D scene...</div>,
});

export default function Home() {
  return (
    <main>
      <GlobeScene />
      <LandingPage />
      <StatusBar />
      <FilterPanel />
      <BlockPanel />
      <TxTooltip />
      <HistoryModal />
      <InteractPanel />
      <CityOverlay />
    </main>
  );
}
