// ============================================================
// src/pages/ProfessorDashboard.jsx
//
// REVISION 2 (Admin Preview):
//   + isAdminPreview state — detected from Firestore doc flag
//   + Orange sticky banner when in preview mode
//   + handleExitPreview() — removes temp doc, navigates to /admin
// ============================================================

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getAuth, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";

import {
  subscribeToProfessorSessions,
  subscribeToActiveProfessorSession,
} from "../repositories/sessionRepository";
import {
  getProfessorByEmail,
  removeAdminTemporaryProfessor,  // ✅ REVISION 2
} from "../repositories/professorRepository";

const auth = getAuth();

export default function ProfessorDashboard() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => setCurrentUser(u));
    return () => unsub();
  }, []);

  const user = currentUser;
  const [professorName, setProfessorName] = useState("");
  const [recentSessions, setRecentSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [elapsed, setElapsed] = useState("");

  // ✅ REVISION 2: Admin preview state
  const [isAdminPreview, setIsAdminPreview] = useState(false);

  // ── Fetch professor name via Repository ──────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const fetchProf = async () => {
      const prof = await getProfessorByEmail(user.email);
      setProfessorName(prof?.name || user.displayName || "Professor");
    };
    fetchProf();
  }, [user]);

  // ✅ REVISION 2: Check if this is an admin preview session
  useEffect(() => {
    if (!user) return;
    const checkPreview = async () => {
      try {
        const snap = await getDoc(doc(db, "professors", user.email));
        if (snap.exists() && snap.data().isAdminPreview === true) {
          setIsAdminPreview(true);
        }
      } catch {
        // Doc doesn't exist or error — not a preview session
      }
    };
    checkPreview();
  }, [user]);

  // ✅ REVISION 2: Exit preview — remove temp doc and go back to admin
  const handleExitPreview = async () => {
    try {
      await removeAdminTemporaryProfessor(user.email);
    } catch {
      // Doc may already be gone — safe to ignore
    }
    navigate("/admin");
  };

  // ── Real-time session listeners via Repository (Observer Pattern) ────────
  useEffect(() => {
    if (!user) return;

    const unsubActive = subscribeToActiveProfessorSession(user.email, (active) => {
      setActiveSession(active || null);
    });

    const unsubRecent = subscribeToProfessorSessions(user.email, (all) => {
      const recent = all.filter((s) => s.status !== "active").slice(0, 5);
      setRecentSessions(recent);
      setLoading(false);
    });

    return () => {
      unsubActive();
      unsubRecent();
    };
  }, [user]);

  // ── Live elapsed timer for active session ────────────────────────────────
  useEffect(() => {
    if (!activeSession) return;
    const tick = () => {
      const start = activeSession.timeIn?.toDate?.() || new Date();
      const diff = Math.floor((Date.now() - start.getTime()) / 1000);
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setElapsed(`${h > 0 ? h + "h " : ""}${m}m ${String(s).padStart(2, "0")}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const handleSignOut = async () => {
    await signOut(auth);
    navigate("/");
  };

  const formatTime = (ts) => {
    if (!ts) return "--:--";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (ts) => {
    if (!ts) return "--";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
  };

  const calcDuration = (timeIn, timeOut) => {
    if (!timeIn || !timeOut) return "--";
    const start = timeIn.toDate ? timeIn.toDate() : new Date(timeIn);
    const end = timeOut.toDate ? timeOut.toDate() : new Date(timeOut);
    const diff = Math.floor((end - start) / 1000);
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    return `${h > 0 ? h + "h " : ""}${m}m`;
  };

  const firstName = professorName.split(" ")[0];

  return (
    <div style={styles.root}>

      {/* ✅ REVISION 2: Admin Preview Banner — sticky, above everything */}
      {isAdminPreview && (
        <div style={styles.previewBanner}>
          <div style={styles.previewBannerLeft}>
            <span style={styles.previewBannerIcon}>👁️</span>
            <span style={styles.previewBannerText}>
              <strong>Admin Preview Mode</strong> — You are viewing as a Professor.
              Sessions created here are real.
            </span>
          </div>
          <button onClick={handleExitPreview} style={styles.previewExitBtn}>
            ✕ Exit Preview
          </button>
        </div>
      )}

      {/* Header */}
      <header style={styles.header}>
        <div style={styles.headerBrand}>
          <div style={styles.headerIcon}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
              stroke="#1A6B2A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" />
            </svg>
          </div>
          <span style={styles.headerTitle}>NEU Lab Log</span>
        </div>
        <div style={styles.headerRight}>
          <div style={styles.headerUserInfo}>
            <span style={styles.headerUserLabel}>LOGGED IN AS</span>
            <span style={styles.headerUserName}>
              {/* ✅ REVISION 2: Show Admin label in preview mode */}
              {isAdminPreview ? "Admin (Preview)" : `Prof. ${firstName}`}
            </span>
          </div>
          {user?.photoURL ? (
            <img src={user.photoURL} alt="avatar" style={styles.avatar} />
          ) : (
            <div style={styles.avatarFallback}>{firstName.charAt(0)}</div>
          )}
          <button onClick={handleSignOut} style={styles.signOutBtn} title="Sign out">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#888"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main style={styles.main}>
        {/* Welcome Card */}
        <div style={styles.welcomeCard}>
          <h1 style={styles.welcomeTitle}>Welcome, Professor {firstName} 👋</h1>
          <p style={styles.welcomeSub}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1A6B2A"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
              style={{ marginRight: 4, flexShrink: 0 }}>
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
            University Laboratory Usage Log System
          </p>
          {activeSession && (
            <div style={styles.activeAlert}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C0392B"
                strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span style={styles.activeAlertText}>
                Active session in <strong>{activeSession.roomName}</strong> — {elapsed}
              </span>
            </div>
          )}
        </div>

        {/* TIME IN Button */}
        <div style={styles.timeInSection}>
          <button
            onClick={() => navigate("/time-in")}
            disabled={!!activeSession}
            style={{ ...styles.timeInBtn, ...(activeSession ? styles.timeInBtnDisabled : {}) }}
          >
            <div style={styles.timeInIconCircle}>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="white"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h3v3m0 4h4m-4 0v-4m0 0h4" />
              </svg>
            </div>
            <div>
              <div style={styles.timeInLabel}>
                {activeSession ? "SESSION IN PROGRESS" : "SCAN QR / TIME IN"}
              </div>
              <div style={styles.timeInSub}>
                {activeSession ? "End your current session first" : "Tap to start a new lab session"}
              </div>
            </div>
          </button>
        </div>

        {/* Active Session Card */}
        {activeSession && (
          <section style={styles.section}>
            <div style={styles.sectionHeader}>
              <h2 style={styles.sectionTitle}>Current Session</h2>
              <span style={styles.activePill}>● ACTIVE</span>
            </div>
            <div style={styles.sessionCard}>
              <div style={styles.sessionCardHeader}>
                <div>
                  <div style={styles.sessionCardLabel}>CURRENT SESSION</div>
                  <div style={styles.sessionCardRoom}>{activeSession.roomName}</div>
                </div>
                <span style={styles.badgeActive}>Active</span>
              </div>
              <div style={styles.sessionGrid}>
                <div>
                  <div style={styles.metaLabel}>DATE</div>
                  <div style={styles.metaValue}>{formatDate(activeSession.timeIn)}</div>
                </div>
                <div>
                  <div style={styles.metaLabel}>DURATION</div>
                  <div style={styles.metaValue}>{elapsed} (so far)</div>
                </div>
                <div>
                  <div style={styles.metaLabel}>TIME IN</div>
                  <div style={styles.metaValue}>{formatTime(activeSession.timeIn)}</div>
                </div>
                <div>
                  <div style={styles.metaLabel}>TIME OUT</div>
                  <div style={{ ...styles.metaValue, color: "#bbb" }}>-- : --</div>
                </div>
              </div>
              <button onClick={() => navigate("/active-session")} style={styles.endSessionBtn}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white"
                  strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                End Session
              </button>
            </div>
          </section>
        )}

        {/* Recent Sessions */}
        <section style={styles.section}>
          <div style={styles.sectionHeader}>
            <h2 style={styles.sectionTitle}>Recent Usage</h2>
          </div>
          {loading ? (
            <div style={styles.emptyState}>Loading sessions...</div>
          ) : recentSessions.length === 0 ? (
            <div style={styles.emptyState}>No past sessions yet.</div>
          ) : (
            <div style={styles.cardList}>
              {recentSessions.map((s) => (
                <div key={s.id} style={styles.sessionCard}>
                  <div style={styles.sessionCardHeader}>
                    <div style={styles.sessionCardRoom}>{s.roomName}</div>
                    <span style={styles.badgeCompleted}>Completed</span>
                  </div>
                  <div style={styles.sessionGrid}>
                    <div>
                      <div style={styles.metaLabel}>DATE</div>
                      <div style={styles.metaValue}>{formatDate(s.timeIn)}</div>
                    </div>
                    <div>
                      <div style={styles.metaLabel}>DURATION</div>
                      <div style={styles.metaValue}>{calcDuration(s.timeIn, s.timeOut)}</div>
                    </div>
                    <div>
                      <div style={styles.metaLabel}>TIME IN</div>
                      <div style={styles.metaValue}>{formatTime(s.timeIn)}</div>
                    </div>
                    <div>
                      <div style={styles.metaLabel}>TIME OUT</div>
                      <div style={styles.metaValue}>{formatTime(s.timeOut)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer style={styles.footer}>
          <p style={styles.footerText}>© {new Date().getFullYear()} New Era University — College of Computing Studies</p>
          <p style={styles.footerVersion}>NEU LAB LOG v1.0</p>
        </footer>
      </main>
    </div>
  );
}

const styles = {
  root: { minHeight: "100vh", backgroundColor: "#f6f8f6", fontFamily: "'Arial', sans-serif" },

  // ✅ REVISION 2: Preview banner styles
  previewBanner: {
    position: "sticky",
    top: 0,
    zIndex: 100,
    backgroundColor: "#FF9800",
    color: "#fff",
    padding: "10px 20px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
    fontFamily: "Arial, sans-serif",
    boxShadow: "0 2px 8px rgba(255,152,0,0.35)",
  },
  previewBannerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  previewBannerIcon: {
    fontSize: 16,
  },
  previewBannerText: {
    fontSize: 13,
    lineHeight: 1.4,
  },
  previewExitBtn: {
    backgroundColor: "#fff",
    color: "#E65100",
    border: "none",
    borderRadius: 6,
    padding: "6px 14px",
    fontSize: 12,
    fontWeight: "bold",
    cursor: "pointer",
    fontFamily: "Arial, sans-serif",
    whiteSpace: "nowrap",
  },

  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 24px", backgroundColor: "#fff", borderBottom: "1px solid rgba(26,107,42,0.1)", position: "sticky", top: 0, zIndex: 50, boxShadow: "0 1px 4px rgba(0,0,0,0.06)" },
  headerBrand: { display: "flex", alignItems: "center", gap: 10 },
  headerIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: "rgba(26,107,42,0.1)", display: "flex", alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontWeight: 700, color: "#1a1a1a", letterSpacing: "-0.3px" },
  headerRight: { display: "flex", alignItems: "center", gap: 10 },
  headerUserInfo: { textAlign: "right", display: "flex", flexDirection: "column" },
  headerUserLabel: { fontSize: 9, fontWeight: 700, color: "#999", letterSpacing: "0.08em", textTransform: "uppercase", lineHeight: 1 },
  headerUserName: { fontSize: 13, fontWeight: 700, color: "#1a1a1a", lineHeight: 1.3 },
  avatar: { width: 36, height: 36, borderRadius: "50%", border: "2px solid rgba(26,107,42,0.2)", objectFit: "cover" },
  avatarFallback: { width: 36, height: 36, borderRadius: "50%", backgroundColor: "rgba(26,107,42,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: "#1A6B2A", border: "2px solid rgba(26,107,42,0.2)" },
  signOutBtn: { background: "none", border: "none", cursor: "pointer", padding: "4px", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center" },
  main: { maxWidth: 600, margin: "0 auto", padding: "16px 16px 80px", display: "flex", flexDirection: "column", gap: 20 },
  welcomeCard: { backgroundColor: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", border: "1px solid rgba(26,107,42,0.05)" },
  welcomeTitle: { fontSize: 26, fontWeight: 900, color: "#1a1a1a", margin: 0, letterSpacing: "-0.5px" },
  welcomeSub: { display: "flex", alignItems: "center", color: "#1A6B2A", fontWeight: 600, fontSize: 13, margin: "6px 0 0" },
  activeAlert: { marginTop: 14, padding: "10px 14px", backgroundColor: "rgba(192,57,43,0.06)", border: "1px solid rgba(192,57,43,0.15)", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 },
  activeAlertText: { fontSize: 12, color: "#C0392B", fontWeight: 500 },
  timeInSection: { display: "flex", flexDirection: "column", alignItems: "center" },
  timeInBtn: { width: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: "40px 24px", backgroundColor: "#1A6B2A", color: "#fff", border: "none", borderRadius: 20, cursor: "pointer", boxShadow: "0 8px 24px rgba(26,107,42,0.25)", transition: "transform 0.1s, box-shadow 0.1s" },
  timeInBtnDisabled: { backgroundColor: "#9db8a2", boxShadow: "none", cursor: "not-allowed" },
  timeInIconCircle: { width: 80, height: 80, borderRadius: "50%", backgroundColor: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center" },
  timeInLabel: { fontSize: 18, fontWeight: 800, letterSpacing: "0.05em", textAlign: "center" },
  timeInSub: { fontSize: 12, opacity: 0.8, textAlign: "center", marginTop: 2 },
  section: { display: "flex", flexDirection: "column", gap: 12 },
  sectionHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2px" },
  sectionTitle: { fontSize: 19, fontWeight: 800, color: "#1a1a1a", margin: 0, letterSpacing: "-0.3px" },
  activePill: { fontSize: 11, fontWeight: 700, color: "#1A6B2A", backgroundColor: "rgba(26,107,42,0.1)", padding: "3px 10px", borderRadius: 99, letterSpacing: "0.03em" },
  cardList: { display: "flex", flexDirection: "column", gap: 12 },
  sessionCard: { backgroundColor: "#fff", borderRadius: 16, padding: "16px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", border: "1px solid rgba(0,0,0,0.05)", display: "flex", flexDirection: "column", gap: 12 },
  sessionCardHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start" },
  sessionCardLabel: { fontSize: 9, fontWeight: 700, color: "#1A6B2A", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 },
  sessionCardRoom: { fontSize: 16, fontWeight: 700, color: "#1a1a1a" },
  badgeActive: { fontSize: 9, fontWeight: 700, color: "#1A6B2A", backgroundColor: "rgba(26,107,42,0.1)", padding: "3px 10px", borderRadius: 99, textTransform: "uppercase", letterSpacing: "0.05em" },
  badgeCompleted: { fontSize: 9, fontWeight: 700, color: "#888", backgroundColor: "#f0f0f0", padding: "3px 10px", borderRadius: 99, textTransform: "uppercase", letterSpacing: "0.05em" },
  sessionGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 8px", paddingTop: 12, borderTop: "1px solid #f0f0f0" },
  metaLabel: { fontSize: 9, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 },
  metaValue: { fontSize: 13, fontWeight: 600, color: "#444" },
  endSessionBtn: { marginTop: 4, width: "100%", padding: "11px", backgroundColor: "#C0392B", color: "#fff", border: "none", borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, letterSpacing: "0.02em" },
  emptyState: { textAlign: "center", color: "#aaa", fontSize: 14, padding: "32px 0" },
  footer: { textAlign: "center", paddingTop: 8 },
  footerText: { fontSize: 11, color: "#bbb", margin: 0 },
  footerVersion: { fontSize: 9, color: "#ccc", textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 4 },
};