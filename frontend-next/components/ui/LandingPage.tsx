"use client";
import { useStore } from "@/stores/useStore";

export default function LandingPage() {
  const visible = useStore((s) => s.landingVisible);
  const setVisible = useStore((s) => s.setLandingVisible);

  if (!visible) return null;

  const handleStart = () => {
    setVisible(false);
  };

  return (
    <div className={`landing ${!visible ? "hidden" : ""}`}>
      <div className="landing-content">
        <div className="landing-logo">
          <div className="landing-icon">🌐</div>
          <h1 className="landing-title">XRPL VISUALIZER</h1>
          <p className="landing-subtitle">
            Real-time 3D visualization of the XRP Ledger
          </p>
        </div>

        <div className="landing-description">
          <p>Watch live transactions fly across the globe as glowing arcs.</p>
          <p>See ledger blocks form on the blockchain ring.</p>
          <p>Dive into City View for a detailed 3D exploration of each block.</p>
        </div>

        <div className="landing-buttons">
          <button className="landing-btn primary" onClick={handleStart}>
            EXPLORE THE LEDGER
          </button>
        </div>
      </div>
    </div>
  );
}
