// ============================================================
// src/pages/TimeIn.jsx
// REFACTORED — Repository Pattern applied
//
// BEFORE: imported addDoc, getDocs, query, where,
//         collection, serverTimestamp, onSnapshot, orderBy
//         directly from "firebase/firestore"
//
// AFTER:  imports only from repositories.
//         This component now only handles UI + navigation.
//
// ✅ FIX: Added useSearchParams to read ?room= from QR code URL.
//         When a professor scans the QR code with their phone camera,
//         the browser opens /time-in?room=M101 directly. Without this
//         fix the page ignores the URL param and shows a blank/choice
//         screen. Now it jumps straight to the Confirm Room screen
//         with the room pre-selected.
// ============================================================

import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom"; // ✅ FIX: added useSearchParams + useParams
import { auth } from "../firebase";
import { Html5Qrcode } from "html5-qrcode";

// ✅ Repository imports — no more direct Firebase calls
import { createSession, checkActiveSession } from "../repositories/sessionRepository";
import { subscribeToActiveRoomNames, FALLBACK_ROOMS } from "../repositories/roomRepository";

export default function TimeIn() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { roomCode } = useParams(); // ✅ reads /time-in/M101 path param
  const user = auth.currentUser;
  const [mode, setMode] = useState("choice");
  const [rooms, setRooms] = useState([]);
  const [roomName, setRoomName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scannerReady, setScannerReady] = useState(false);
  const scannerRef = useRef(null);
  const scannerDivId = "qr-reader";

  // ── Load active rooms via Repository (Observer Pattern) ──────────────────
  useEffect(() => {
    const unsub = subscribeToActiveRoomNames((activeRooms) => {
      setRooms(activeRooms);
    });
    return () => unsub();
  }, []);

  // ✅ FIX: Read room from URL hash (#M101) — Samsung camera never strips the hash.
  // Also checks path param (/time-in/M101) and query param (?room=M101) as fallbacks.
  useEffect(() => {
    const roomFromHash  = window.location.hash
      ? decodeURIComponent(window.location.hash.replace("#", "")).trim().toUpperCase()
      : null;
    const roomFromPath  = roomCode
      ? decodeURIComponent(roomCode).trim().toUpperCase()
      : null;
    const roomFromQuery = searchParams.get("room")
      ? searchParams.get("room").trim().toUpperCase()
      : null;

    const detected = roomFromHash || roomFromPath || roomFromQuery;
    if (detected) {
      setRoomName(detected);
      setMode("manual");
    }
  }, [roomCode, searchParams]);

  // ── Start QR Scanner ──────────────────────────────────────────────────────
  useEffect(() => {
    if (mode !== "scan") return;
    let html5QrCode = null;
    let stopped = false;

    const timer = setTimeout(() => {
      html5QrCode = new Html5Qrcode(scannerDivId);
      scannerRef.current = html5QrCode;

      html5QrCode
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            if (stopped) return;
            stopped = true;
            html5QrCode.stop().then(() => {
              const validRooms = rooms.length > 0 ? rooms : FALLBACK_ROOMS;
              const matched = validRooms.find(
                (r) => r.toLowerCase() === decodedText.trim().toLowerCase()
              );
              if (matched) {
                setRoomName(matched);
                setMode("manual");
              } else {
                try {
                  const url = new URL(decodedText);
                  // ✅ FIX: Check hash (#M105) first, then query param (?room=M105)
                  const roomFromHash = url.hash
                    ? decodeURIComponent(url.hash.replace("#", "")).trim().toUpperCase()
                    : null;
                  const roomFromQuery = url.searchParams.get("room")
                    ? url.searchParams.get("room").trim().toUpperCase()
                    : null;
                  const roomFromUrl = roomFromHash || roomFromQuery;
                  const matchedFromUrl = validRooms.find(
                    (r) => r.toUpperCase() === roomFromUrl
                  );
                  if (matchedFromUrl) {
                    setRoomName(matchedFromUrl);
                    setMode("manual");
                    return;
                  }
                } catch (_) {}
                setError(`QR code not recognized: "${decodedText}". Please select manually.`);
                setMode("manual");
              }
            }).catch(() => setMode("manual"));
          },
          () => {}
        )
        .then(() => setScannerReady(true))
        .catch(() => {
          setError("Camera access denied. Please use manual input instead.");
          setMode("manual");
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      stopped = true;
      if (scannerRef.current) {
        // ✅ FIX: Only call stop() if scanner is actually running.
        // Calling stop() when scanner never started throws an uncaught error
        // that crashes the whole component — causing the blank page bug.
        try {
          const state = scannerRef.current.getState?.();
          if (state === 2 || state === 3) { // 2=SCANNING, 3=PAUSED
            scannerRef.current.stop().catch(() => {});
          }
        } catch (_) {}
        scannerRef.current = null;
      }
    };
  }, [mode]);

  // ── Submit Time In via Repository ─────────────────────────────────────────
  const handleTimeIn = async () => {
    if (!roomName.trim()) {
      setError("Please select a room.");
      return;
    }
    setLoading(true);
    setError("");

    try {
      // ✅ Repository call — no Firestore code here
      const hasActive = await checkActiveSession(user.email);
      if (hasActive) {
        setError("You already have an active session. Please end it first.");
        setLoading(false);
        return;
      }

      // ✅ Repository call — no addDoc here
      const docRef = await createSession(
        user.email,
        user.displayName || "",
        roomName.trim()
      );

      navigate("/active-session", { state: { sessionId: docRef.id } });
    } catch (e) {
      setError("Failed to start session. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div style={styles.root}>
      {/* Header */}
      <header style={styles.header}>
        <button onClick={() => navigate("/professor")} style={styles.backBtn}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1A6B2A"
            strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span style={styles.headerTitle}>New Lab Session</span>
        <div style={{ width: 32 }} />
      </header>

      <main style={styles.main}>
        {/* ── CHOICE SCREEN ── */}
        {mode === "choice" && (
          <>
            <div style={styles.choiceHero}>
              <div style={styles.choiceIconWrap}>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none"
                  stroke="#1A6B2A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <path d="M14 14h3v3m0 4h4m-4 0v-4m0 0h4" />
                </svg>
              </div>
              <h1 style={styles.choiceTitle}>Start a Lab Session</h1>
              <p style={styles.choiceSub}>Scan the room's QR code or select the room manually</p>
            </div>

            <div style={styles.choiceBtns}>
              <button onClick={() => setMode("scan")} style={styles.choiceBtnPrimary}>
                <div style={styles.choiceBtnIcon}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none"
                    stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <path d="M14 14h3v3m0 4h4m-4 0v-4m0 0h4" />
                  </svg>
                </div>
                <div>
                  <div style={styles.choiceBtnLabel}>Scan QR Code</div>
                  <div style={styles.choiceBtnSub}>Point camera at room QR</div>
                </div>
              </button>

              <button onClick={() => setMode("manual")} style={styles.choiceBtnSecondary}>
                <div style={styles.choiceBtnIconGreen}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none"
                    stroke="#1A6B2A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </div>
                <div>
                  <div style={{ ...styles.choiceBtnLabel, color: "#1a1a1a" }}>Select Room</div>
                  <div style={styles.choiceBtnSub}>Choose from room list</div>
                </div>
              </button>
            </div>
          </>
        )}

        {/* ── QR SCAN SCREEN ── */}
        {mode === "scan" && (
          <>
            <div style={styles.scanHeader}>
              <h2 style={styles.scanTitle}>Scan Room QR Code</h2>
              <p style={styles.scanSub}>Point your camera at the QR code posted in the lab</p>
            </div>
            <div style={styles.scannerWrapper}>
              <div id={scannerDivId} style={styles.scannerDiv} />
              {!scannerReady && (
                <div style={styles.scannerLoading}>
                  <div style={styles.spinner} />
                  <span>Starting camera...</span>
                </div>
              )}
            </div>
            {error && <div style={styles.errorBox}>{error}</div>}
            <button onClick={() => { setMode("manual"); setError(""); }} style={styles.switchBtn}>
              Can't scan? Select room manually instead
            </button>
          </>
        )}

        {/* ── MANUAL / CONFIRM SCREEN ── */}
        {mode === "manual" && (
          <>
            <div style={styles.manualHero}>
              <h2 style={styles.manualTitle}>{roomName ? "Confirm Room" : "Select Room"}</h2>
              <p style={styles.manualSub}>
                {roomName
                  ? "QR scanned successfully! Confirm the room below."
                  : "Select the lab room from the dropdown"}
              </p>
            </div>

            <div style={styles.inputCard}>
              <label style={styles.inputLabel}>SELECT ROOM / LAB</label>
              <div style={styles.selectWrapper}>
                <select
                  value={roomName}
                  onChange={(e) => { setRoomName(e.target.value); setError(""); }}
                  style={{
                    ...styles.input,
                    appearance: "none",
                    WebkitAppearance: "none",
                    MozAppearance: "none",
                    paddingRight: 44,
                    cursor: "pointer",
                    color: roomName ? "#1a1a1a" : "#aaa",
                  }}
                >
                  <option value="" disabled>— Select a room —</option>
                  {rooms.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <div style={styles.selectArrow}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="#1A6B2A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>
              {error && <div style={styles.errorBox}>{error}</div>}
            </div>

            {/* Time preview */}
            <div style={styles.previewCard}>
              <div style={styles.previewRow}>
                <span style={styles.previewLabel}>DATE</span>
                <span style={styles.previewValue}>
                  {new Date().toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
              <div style={styles.previewDivider} />
              <div style={styles.previewRow}>
                <span style={styles.previewLabel}>TIME IN</span>
                <span style={styles.previewValue}>
                  {new Date().toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })} (now)
                </span>
              </div>
              <div style={styles.previewDivider} />
              <div style={styles.previewRow}>
                <span style={styles.previewLabel}>PROFESSOR</span>
                <span style={styles.previewValue}>{user?.displayName || user?.email}</span>
              </div>
            </div>

            <button
              onClick={handleTimeIn}
              disabled={loading || !roomName.trim()}
              style={{
                ...styles.confirmBtn,
                ...(loading || !roomName.trim() ? styles.confirmBtnDisabled : {}),
              }}
            >
              {loading ? "Starting Session..." : "✓ Confirm Time In"}
            </button>

            <button
              onClick={() => { setMode("choice"); setRoomName(""); setError(""); }}
              style={styles.switchBtn}
            >
              ← Back to options
            </button>
          </>
        )}
      </main>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

const styles = {
  root: { minHeight: "100vh", backgroundColor: "#f6f8f6", fontFamily: "'Arial', sans-serif" },
  header: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "12px 20px", backgroundColor: "#fff",
    borderBottom: "1px solid rgba(26,107,42,0.1)",
    position: "sticky", top: 0, zIndex: 50,
    boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
  },
  backBtn: { background: "none", border: "none", cursor: "pointer", padding: 4, borderRadius: 8, display: "flex" },
  headerTitle: { fontSize: 16, fontWeight: 700, color: "#1a1a1a" },
  main: { maxWidth: 500, margin: "0 auto", padding: "24px 16px 60px", display: "flex", flexDirection: "column", gap: 20 },
  choiceHero: { textAlign: "center", padding: "12px 0" },
  choiceIconWrap: { width: 80, height: 80, borderRadius: "50%", backgroundColor: "rgba(26,107,42,0.1)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" },
  choiceTitle: { fontSize: 24, fontWeight: 900, color: "#1a1a1a", margin: "0 0 8px", letterSpacing: "-0.5px" },
  choiceSub: { fontSize: 13, color: "#888", margin: 0 },
  choiceBtns: { display: "flex", flexDirection: "column", gap: 12 },
  choiceBtnPrimary: { display: "flex", alignItems: "center", gap: 16, padding: "20px 24px", backgroundColor: "#1A6B2A", color: "#fff", border: "none", borderRadius: 16, cursor: "pointer", boxShadow: "0 4px 16px rgba(26,107,42,0.25)", textAlign: "left" },
  choiceBtnSecondary: { display: "flex", alignItems: "center", gap: 16, padding: "20px 24px", backgroundColor: "#fff", border: "2px solid rgba(26,107,42,0.2)", borderRadius: 16, cursor: "pointer", textAlign: "left" },
  choiceBtnIcon: { width: 52, height: 52, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  choiceBtnIconGreen: { width: 52, height: 52, borderRadius: 12, backgroundColor: "rgba(26,107,42,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  choiceBtnLabel: { fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 2 },
  choiceBtnSub: { fontSize: 12, color: "rgba(255,255,255,0.7)" },
  scanHeader: { textAlign: "center" },
  scanTitle: { fontSize: 22, fontWeight: 800, color: "#1a1a1a", margin: "0 0 6px" },
  scanSub: { fontSize: 13, color: "#888", margin: 0 },
  scannerWrapper: { position: "relative", borderRadius: 16, overflow: "hidden", backgroundColor: "#000", minHeight: 300 },
  scannerDiv: { width: "100%", minHeight: 300 },
  scannerLoading: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, color: "#fff", fontSize: 13 },
  spinner: { width: 32, height: 32, border: "3px solid rgba(255,255,255,0.3)", borderTop: "3px solid #fff", borderRadius: "50%", animation: "spin 0.8s linear infinite" },
  manualHero: { textAlign: "center" },
  manualTitle: { fontSize: 22, fontWeight: 800, color: "#1a1a1a", margin: "0 0 6px" },
  manualSub: { fontSize: 13, color: "#888", margin: 0 },
  inputCard: { backgroundColor: "#fff", borderRadius: 16, padding: "20px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", display: "flex", flexDirection: "column", gap: 8 },
  inputLabel: { fontSize: 10, fontWeight: 700, color: "#aaa", letterSpacing: "0.1em", textTransform: "uppercase" },
  selectWrapper: { position: "relative", width: "100%" },
  input: { width: "100%", padding: "14px 16px", fontSize: 15, fontWeight: 600, border: "2px solid rgba(26,107,42,0.2)", borderRadius: 10, outline: "none", fontFamily: "'Arial', sans-serif", boxSizing: "border-box", backgroundColor: "#fafafa", color: "#1a1a1a" },
  selectArrow: { position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", display: "flex", alignItems: "center" },
  previewCard: { backgroundColor: "#fff", borderRadius: 16, padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", display: "flex", flexDirection: "column", gap: 0 },
  previewRow: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0" },
  previewDivider: { height: 1, backgroundColor: "#f0f0f0" },
  previewLabel: { fontSize: 10, fontWeight: 700, color: "#aaa", letterSpacing: "0.1em", textTransform: "uppercase" },
  previewValue: { fontSize: 13, fontWeight: 600, color: "#444" },
  confirmBtn: { width: "100%", padding: "16px", backgroundColor: "#1A6B2A", color: "#fff", border: "none", borderRadius: 14, fontSize: 16, fontWeight: 800, cursor: "pointer", letterSpacing: "0.02em", boxShadow: "0 4px 16px rgba(26,107,42,0.3)" },
  confirmBtnDisabled: { backgroundColor: "#9db8a2", boxShadow: "none", cursor: "not-allowed" },
  switchBtn: { background: "none", border: "none", color: "#1A6B2A", fontSize: 13, fontWeight: 600, cursor: "pointer", textAlign: "center", textDecoration: "underline", padding: "4px" },
  errorBox: { backgroundColor: "rgba(192,57,43,0.08)", border: "1px solid rgba(192,57,43,0.2)", borderRadius: 8, padding: "10px 14px", fontSize: 13, color: "#C0392B", fontWeight: 500 },
};