"use client";
import { useRef, useEffect, useState, useCallback } from "react";
import { useStore } from "@/stores/useStore";
import { RIPPLE_EPOCH } from "@/lib/constants";
import { ledgerToBlockData } from "@/lib/xrpl-client";
import type { BlockData } from "@/lib/types";

function formatBlockTime(closeTime?: number) {
  if (!closeTime) return "";
  const d = (typeof closeTime === "number" && closeTime < 1e12)
    ? new Date((closeTime + RIPPLE_EPOCH) * 1000)
    : new Date(closeTime);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * City view wrapper. The CityView class from city-view.js is loaded
 * dynamically (it relies heavily on DOM and imperative Three.js).
 * For this migration, the city-view stays as a JS module and is
 * initialized when a block is selected for city mode.
 */
export default function CityOverlay() {
  const cityBlock = useStore((s) => s.cityBlock);
  const cityActive = useStore((s) => s.cityActive);
  const setCityBlock = useStore((s) => s.setCityBlock);
  const setCityActive = useStore((s) => s.setCityActive);
  const xrplClient = useStore((s) => s.xrplClient);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const cityViewRef = useRef<any>(null);
  const [navBusy, setNavBusy] = useState(false);
  const [searchVal, setSearchVal] = useState("");
  const [searchStatus, setSearchStatus] = useState("");

  // Dynamic import and init
  useEffect(() => {
    if (!cityActive || !cityBlock) return;

    let cancelled = false;

    async function init() {
      // Dynamically import the CityView (imperative Three.js)
      const mod = await import("@/lib/city-view");
      if (cancelled) return;

      const canvas = canvasRef.current!;
      const overlay = overlayRef.current!;

      if (!cityViewRef.current) {
        cityViewRef.current = new mod.CityView(canvas, overlay);
      }

      cityViewRef.current.open(cityBlock);
    }

    init();

    return () => {
      cancelled = true;
      if (cityViewRef.current) {
        cityViewRef.current.close();
      }
    };
  }, [cityActive, cityBlock]);

  const handleClose = useCallback(() => {
    if (cityViewRef.current) cityViewRef.current.close();
    setCityActive(false);
    setCityBlock(null);
  }, [setCityActive, setCityBlock]);

  const handleNav = useCallback(async (delta: number) => {
    if (navBusy || !cityBlock) return;
    const targetIdx = cityBlock.ledger_index + delta;
    if (targetIdx < 1) return;
    setNavBusy(true);
    setSearchStatus("");
    try {
      const ledger = await xrplClient.getLedger(targetIdx);
      if (!ledger) throw new Error("Ledger not found");
      const blockData = ledgerToBlockData(ledger);
      if (cityViewRef.current) cityViewRef.current.close();
      setCityBlock(blockData);
      if (cityViewRef.current) cityViewRef.current.open(blockData);
    } catch {
      setSearchStatus(`Ledger #${targetIdx} not available`);
      setTimeout(() => setSearchStatus(""), 3000);
    }
    setNavBusy(false);
  }, [navBusy, cityBlock, xrplClient, setCityBlock]);

  const handleSearch = useCallback(async () => {
    if (!searchVal.trim() || navBusy) return;
    setNavBusy(true);
    setSearchStatus("");
    try {
      let targetIdx: number;
      if (/^\d+$/.test(searchVal.trim())) {
        targetIdx = parseInt(searchVal.trim(), 10);
      } else {
        let dateStr = searchVal.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) dateStr += "T00:00:00";
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) { setSearchStatus("Invalid format"); setNavBusy(false); return; }
        if (date > new Date()) { setSearchStatus("Future date"); setNavBusy(false); return; }
        setSearchStatus("Searching...");
        targetIdx = await xrplClient.ledgerIndexForDate(date);
      }
      setSearchStatus("Loading...");
      const ledger = await xrplClient.getLedger(targetIdx);
      if (!ledger) throw new Error("Not found");
      const blockData = ledgerToBlockData(ledger);
      if (cityViewRef.current) cityViewRef.current.close();
      setCityBlock(blockData);
      if (cityViewRef.current) cityViewRef.current.open(blockData);
      setSearchVal("");
      setSearchStatus("");
    } catch {
      setSearchStatus("Not found");
      setTimeout(() => setSearchStatus(""), 3000);
    }
    setNavBusy(false);
  }, [searchVal, navBusy, xrplClient, setCityBlock]);

  // Escape key handler
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && cityActive) handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cityActive, handleClose]);

  if (!cityActive || !cityBlock) return null;

  return (
    <div className="city-container">
      <canvas ref={canvasRef} id="city-canvas" />
      <div ref={overlayRef} id="city-overlay" className="city-overlay">
        {/* City info bar */}
        <div className="city-top-bar">
          <button className="ui-btn city-back-btn" onClick={handleClose}>
            ← BACK TO GLOBE
          </button>
          <div className="city-ledger-info">
            <div style={{ color: "var(--cyan)", fontWeight: 700, letterSpacing: 2, marginBottom: 4 }}>
              LEDGER #{cityBlock.ledger_index}
            </div>
            <div>{cityBlock.txn_count} transactions</div>
            <div style={{ color: "var(--text-dim)", fontSize: 11 }}>{cityBlock.dominantType}</div>
          </div>
          <div className="city-block-time">{formatBlockTime(cityBlock.close_time)}</div>
        </div>

        {/* Navigation */}
        <div className="city-nav">
          <button className={`ui-btn ${navBusy ? "loading" : ""}`} onClick={() => handleNav(-1)}>◀ PREV</button>
          <div className="city-search">
            <input
              className="city-search-input"
              placeholder="Ledger # or date"
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            />
            <button className="ui-btn" onClick={handleSearch}>GO</button>
          </div>
          <button className={`ui-btn ${navBusy ? "loading" : ""}`} onClick={() => handleNav(1)}>NEXT ▶</button>
        </div>
        {searchStatus && <div className="city-search-status">{searchStatus}</div>}

        {/* Popup container for building detail */}
        <div id="city-popup" className="city-popup" />
      </div>
    </div>
  );
}
