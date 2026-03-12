// ============================================================
// src/pages/ActiveSession.jsx
// REFACTORED — Repository Pattern applied
//
// BEFORE: imported collection, query, where, doc, updateDoc,
//         serverTimestamp, onSnapshot directly from "firebase/firestore"
//
// AFTER:  imports only from sessionRepository.
//         This component now only handles UI + timer + navigation.
//
// ✅ FIX: Detects admin Force Time Out by watching session status.
//         If status changes to "completed" externally, professor's
//         screen automatically shows a "Session Ended by Admin" screen.
// ============================================================

import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { auth } from "../firebase";

// ✅ Repository imports — no more direct Firebase calls
import {
  subscribeToSession,
  subscribeToActiveProfessorSession,
  endSession,
} from "../repositories/sessionRepository";

export default function ActiveSession() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = auth.currentUser;
  const [session, setSession] = useState(null);
  const [sessionId, setSessionId] = useState(location.state?.sessionId || null);
  const [elapsed, setElapsed] = useState({ h: 0, m: 0, s: 0 });
  const [loading, setLoading] = useState(true);
  const [timingOut, setTimingOut] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // ✅ FIX: Track whether session was ended by admin force time out
  const [forcedOut, setForcedOut] = useState(false);

  // ── Find active session via Repository (Observer Pattern) ────────────────
  useEffect(() => {
    if (!user) return;

    if (sessionId) {
      // ✅ Repository call — subscribe to specific session
      const unsub = subscribeToSession(sessionId, (data) => {
        // ✅ FIX: If session was completed externally (admin Force Time Out),
        //         show the forced-out screen instead of keeping timer running
        if (data && data.status === "completed" && !confirmed) {
          setSession(data);
          setForcedOut(true);
          setLoading(false);
          return;
        }
        setSession(data);
        setLoading(false);
      });
      return () => unsub();
    } else {
      // ✅ Repository call — find active session by professor email
      const unsub = subscribeToActiveProfessorSession(user.email, (data) => {
        // ✅ FIX: If no active session found and we weren't the ones who ended it,
        //         it means admin force timed out — redirect back to dashboard
        if (!data && !confirmed) {
          setSession(null);
          setForcedOut(true);
          setLoading(false);
          return;
        }
        if (data) {
          setSession(data);
          setSessionId(data.id);
        } else {
          setSession(null);
        }
        setLoading(false);
      });
      return () => unsub();
    }
  }, [user, sessionId, confirmed]);

  // ── Live elapsed timer ───────────────────────────────────────────────────
  useEffect(() => {
    if (!session?.timeIn) return;
    // ✅ FIX: Stop the timer if session is no longer active
    if (session?.status === "completed") return;
    const tick = () => {
      const start = session.timeIn.toDate ? session.timeIn.toDate() : new Date(session.timeIn);
      const diff = Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000));
      setElapsed({
        h: Math.floor(diff / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session]);

  // ── Time Out via Repository ──────────────────────────────────────────────
  const handleTimeOut = async () => {
    if (!session?.id) return;
    setTimingOut(true);
    try {
      const start = session.timeIn.toDate ? session.timeIn.toDate() : new Date(session.timeIn);
      const durationSeconds = Math.floor((new Date() - start) / 1000);

      // ✅ Repository call — no updateDoc here
      await endSession(session.id, durationSeconds);

      setConfirmed(true);
      setTimeout(() => navigate("/professor"), 2500);
    } catch (e) {
      alert("Failed to record Time Out. Please try again.");
      setTimingOut(false);
    }
  };

  const formatTime = (ts) => {
    if (!ts) return "--:--";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };

  const formatDate = (ts) => {
    if (!ts) return "--";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  };

  // ── Success Screen (Professor timed out themselves) ──────────────────────
  if (confirmed) {
    return (
      <div style={styles.root}>
        <div style={styles.successScreen}>
          <div style={styles.successIcon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h1 style={styles.successTitle}>Session Ended!</h1>
          <p style={styles.successSub}>
            Your session in <strong>{session?.roomName}</strong> has been recorded.
          </p>
          <p style={styles.successDuration}>
            Total time: {elapsed.h > 0 ? `${elapsed.h}h ` : ""}{elapsed.m}m {elapsed.s}s
          </p>
          <p style={styles.successRedirect}>Returning to dashboard...</p>
        </div>
      </div>
    );
  }

  // ✅ FIX: Force Time Out screen — shown when admin ends the session remotely
  if (forcedOut) {
    return (
      <div style={styles.root}>
        <div style={styles.successScreen}>
          <div style={{ ...styles.successIcon, backgroundColor: "#C0392B", boxShadow: "0 8px 24px rgba(192,57,43,0.3)" }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h1 style={{ ...styles.successTitle, color: "#C0392B" }}>Session Ended by Admin</h1>
          <p style={styles.successSub}>
            Your session in <strong>{session?.roomName || "the lab"}</strong> was ended by the administrator.
          </p>
          <p style={{ fontSize: 13, color: "#aaa", margin: 0 }}>Your session has been recorded.</p>
          <button
            onClick={() => navigate("/professor")}
            style={{ marginTop: 16, padding: "13px 32px", backgroundColor: "#1A6B2A", color: "#fff", border: "none", borderRadius: 12, fontSize: 15, fontWeight: 700, cursor: "pointer" }}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={styles.root}>
        <div style={styles.centered}>
          <div style={styles.spinner} />
          <p style={{ color: "#888", marginTop: 12 }}>Loading session...</p>
        </div>
      </div>
    );
  }

  // ── No active session ────────────────────────────────────────────────────
  if (!session) {
    return (
      <div style={styles.root}>
        <div style={styles.centered}>
          <p style={{ color: "#888", fontSize: 15 }}>No active session found.</p>
          <button onClick={() => navigate("/professor")} style={styles.backToDash}>
            ← Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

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
        <span style={styles.headerTitle}>Active Session</span>
        <span style={styles.livePill}>● LIVE</span>
      </header>

      <main style={styles.main}>
        {/* Room Card */}
        <div style={styles.roomCard}>
          <div style={styles.roomCardTop}>
            <div style={styles.roomIcon}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                stroke="#1A6B2A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
            </div>
            <div>
              <div style={styles.roomLabel}>CURRENTLY IN</div>
              <div style={styles.roomName}>{session.roomName}</div>
            </div>
          </div>
          <div style={styles.roomDate}>{formatDate(session.timeIn)}</div>
        </div>

        {/* Big Timer */}
        <div style={styles.timerCard}>
          <div style={styles.timerLabel}>ELAPSED TIME</div>
          <div style={styles.timerDisplay}>
            <span style={styles.timerNumber}>{String(elapsed.h).padStart(2, "0")}</span>
            <span style={styles.timerColon}>:</span>
            <span style={styles.timerNumber}>{String(elapsed.m).padStart(2, "0")}</span>
            <span style={styles.timerColon}>:</span>
            <span style={styles.timerNumber}>{String(elapsed.s).padStart(2, "0")}</span>
          </div>
          <div style={styles.timerSublabels}>
            <span>HRS</span><span>MIN</span><span>SEC</span>
          </div>
        </div>

        {/* Session Info Grid */}
        <div style={styles.infoCard}>
          <div style={styles.infoRow}>
            <div style={styles.infoCell}>
              <div style={styles.infoLabel}>TIME IN</div>
              <div style={styles.infoValue}>{formatTime(session.timeIn)}</div>
            </div>
            <div style={styles.infoCell}>
              <div style={styles.infoLabel}>TIME OUT</div>
              <div style={{ ...styles.infoValue, color: "#ccc" }}>-- : -- : --</div>
            </div>
          </div>
          <div style={styles.infoDivider} />
          <div style={styles.infoRow}>
            <div style={styles.infoCell}>
              <div style={styles.infoLabel}>PROFESSOR</div>
              <div style={styles.infoValue}>{session.professorName || user?.displayName}</div>
            </div>
            <div style={styles.infoCell}>
              <div style={styles.infoLabel}>STATUS</div>
              <div style={{ ...styles.infoValue, color: "#1A6B2A" }}>● Active</div>
            </div>
          </div>
        </div>

        {/* Time Out Button */}
        {!showConfirm ? (
          <button onClick={() => setShowConfirm(true)} style={styles.timeOutBtn}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            TIME OUT
          </button>
        ) : (
          <div style={styles.confirmBox}>
            <div style={styles.confirmTitle}>End this session?</div>
            <p style={styles.confirmText}>
              You are about to time out from <strong>{session.roomName}</strong>.<br />
              Duration so far: <strong>{elapsed.h > 0 ? `${elapsed.h}h ` : ""}{elapsed.m}m {elapsed.s}s</strong>
            </p>
            <div style={styles.confirmBtns}>
              <button onClick={() => setShowConfirm(false)} style={styles.cancelBtn} disabled={timingOut}>
                Cancel
              </button>
              <button onClick={handleTimeOut} style={styles.confirmTimeOutBtn} disabled={timingOut}>
                {timingOut ? "Recording..." : "Yes, Time Out"}
              </button>
            </div>
          </div>
        )}

        <p style={styles.hint}>Tap TIME OUT when you're done using the lab</p>
      </main>
    </div>
  );
}

const styles = {
  root: { minHeight: "100vh", backgroundColor: "#f6f8f6", fontFamily: "'Arial', sans-serif" },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", backgroundColor: "#fff", borderBottom: "1px solid rgba(26,107,42,0.1)", position: "sticky", top: 0, zIndex: 50, boxShadow: "0 1px 4px rgba(0,0,0,0.06)" },
  backBtn: { background: "none", border: "none", cursor: "pointer", padding: 4, borderRadius: 8, display: "flex" },
  headerTitle: { fontSize: 16, fontWeight: 700, color: "#1a1a1a" },
  livePill: { fontSize: 11, fontWeight: 700, color: "#1A6B2A", backgroundColor: "rgba(26,107,42,0.1)", padding: "4px 10px", borderRadius: 99 },
  main: { maxWidth: 500, margin: "0 auto", padding: "20px 16px 60px", display: "flex", flexDirection: "column", gap: 16 },
  roomCard: { backgroundColor: "#fff", borderRadius: 16, padding: "20px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", border: "1px solid rgba(26,107,42,0.08)" },
  roomCardTop: { display: "flex", alignItems: "center", gap: 14, marginBottom: 10 },
  roomIcon: { width: 46, height: 46, borderRadius: 12, backgroundColor: "rgba(26,107,42,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  roomLabel: { fontSize: 9, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 },
  roomName: { fontSize: 18, fontWeight: 800, color: "#1a1a1a", letterSpacing: "-0.3px" },
  roomDate: { fontSize: 12, color: "#888", fontWeight: 500 },
  timerCard: { backgroundColor: "#1A6B2A", borderRadius: 20, padding: "32px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8, boxShadow: "0 8px 24px rgba(26,107,42,0.3)" },
  timerLabel: { fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.6)", letterSpacing: "0.15em", textTransform: "uppercase" },
  timerDisplay: { display: "flex", alignItems: "center", gap: 4 },
  timerNumber: { fontSize: 64, fontWeight: 900, color: "#fff", lineHeight: 1, letterSpacing: "-2px", fontVariantNumeric: "tabular-nums", minWidth: 80, textAlign: "center" },
  timerColon: { fontSize: 52, fontWeight: 900, color: "rgba(255,255,255,0.5)", lineHeight: 1, marginBottom: 4 },
  timerSublabels: { display: "flex", gap: 0, width: "100%", justifyContent: "space-around", paddingTop: 4 },
  infoCard: { backgroundColor: "#fff", borderRadius: 16, padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" },
  infoRow: { display: "flex", gap: 8 },
  infoCell: { flex: 1, padding: "8px 0" },
  infoLabel: { fontSize: 9, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 },
  infoValue: { fontSize: 13, fontWeight: 700, color: "#333" },
  infoDivider: { height: 1, backgroundColor: "#f0f0f0", margin: "4px 0" },
  timeOutBtn: { width: "100%", padding: "20px", backgroundColor: "#C0392B", color: "#fff", border: "none", borderRadius: 16, fontSize: 20, fontWeight: 900, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, letterSpacing: "0.05em", boxShadow: "0 8px 24px rgba(192,57,43,0.35)" },
  confirmBox: { backgroundColor: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 4px 16px rgba(0,0,0,0.1)", border: "2px solid rgba(192,57,43,0.2)" },
  confirmTitle: { fontSize: 18, fontWeight: 800, color: "#1a1a1a", marginBottom: 8 },
  confirmText: { fontSize: 13, color: "#666", lineHeight: 1.6, marginBottom: 20 },
  confirmBtns: { display: "flex", gap: 10 },
  cancelBtn: { flex: 1, padding: "13px", backgroundColor: "#f0f0f0", color: "#666", border: "none", borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: "pointer" },
  confirmTimeOutBtn: { flex: 2, padding: "13px", backgroundColor: "#C0392B", color: "#fff", border: "none", borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: "pointer", boxShadow: "0 4px 12px rgba(192,57,43,0.3)" },
  hint: { textAlign: "center", fontSize: 12, color: "#bbb", margin: 0 },
  successScreen: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 32, textAlign: "center", gap: 12 },
  successIcon: { width: 88, height: 88, borderRadius: "50%", backgroundColor: "#1A6B2A", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 24px rgba(26,107,42,0.3)", marginBottom: 8 },
  successTitle: { fontSize: 28, fontWeight: 900, color: "#1a1a1a", margin: 0 },
  successSub: { fontSize: 15, color: "#555", margin: 0 },
  successDuration: { fontSize: 20, fontWeight: 800, color: "#1A6B2A", margin: "8px 0 0" },
  successRedirect: { fontSize: 12, color: "#aaa", margin: 0 },
  centered: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", gap: 16 },
  spinner: { width: 36, height: 36, border: "3px solid #eee", borderTop: "3px solid #1A6B2A", borderRadius: "50%", animation: "spin 0.8s linear infinite" },
  backToDash: { padding: "10px 24px", backgroundColor: "#1A6B2A", color: "#fff", border: "none", borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 8 },
};