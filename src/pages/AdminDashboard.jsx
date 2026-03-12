// ============================================================
// src/pages/AdminDashboard.jsx
// VERSION 1.1 — All 4 Revisions Applied
//
// REVISION 1: Professor Archive (replaces Delete)
// REVISION 2: Room Management Full Redesign
// REVISION 3: Lab Usage Logs Quick Filter Buttons
// REVISION 4: QR Code Generator Tab Removed
// ============================================================

import { useState, useEffect, useRef } from "react";
import { auth } from "../firebase";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react"; // ✅ KEPT — used in Room QR modal
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

// ✅ Repository imports
import { subscribeToAllSessions, endSession } from "../repositories/sessionRepository";
import {
  subscribeToProfessors,
  addProfessor,
  professorExists,
  toggleProfessorBlock,
  archiveProfessor,          // ✅ REVISION 1: new import
} from "../repositories/professorRepository";
import {
  subscribeToRooms,
  subscribeToActiveRoomNames,
  addRoom,
  roomExists,
  toggleRoomStatus,
  deleteRoom,
  forceTimeOutRoom,          // ✅ REVISION 2: new import
  FALLBACK_ROOMS,
} from "../repositories/roomRepository";

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const DEPARTMENTS = [
  "College of Computing Studies",
  "College of Engineering",
  "College of Arts and Sciences",
  "College of Business Administration",
  "College of Education",
  "College of Nursing",
];

const BRAND = {
  green: "#1A6B2A", greenLight: "#e8f5ea", greenMid: "#c8e6c9",
  red: "#C0392B", redLight: "#fdecea", white: "#ffffff",
  bg: "#f4f7f4", text: "#1a2e1c", textMuted: "#5a7a5e", border: "#d6e8d8",
};

const PIE_COLORS = ["#1A6B2A","#2e9e43","#4caf50","#81c784","#C0392B","#e57373","#FF9800","#64b5f6"];

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const getInitials = (name = "") => name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const formatDate = (ts) => { if (!ts) return "—"; const d = ts.toDate ? ts.toDate() : new Date(ts); return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }); };
const formatTime = (ts) => { if (!ts) return "—"; const d = ts.toDate ? ts.toDate() : new Date(ts); return d.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" }); };
const formatDuration = (sec) => {
  if (sec === null || sec === undefined || isNaN(sec)) return "—";
  if (sec === 0) return "0s";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h > 0 ? h + "h " : ""}${m > 0 ? m + "m " : ""}${s > 0 || (!h && !m) ? s + "s" : ""}`.trim();
};
const toCSV = (rows, cols) => { const header = cols.map(c => c.label).join(","); const body = rows.map(r => cols.map(c => `"${(r[c.key] ?? "").toString().replace(/"/g, '""')}"`).join(",")).join("\n"); return header + "\n" + body; };
const downloadCSV = (content, filename) => { const blob = new Blob([content], { type: "text/csv" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url); };

// ─── REVISION 3: QUICK FILTER HELPERS ────────────────────────────────────────
const getTodayString = () => {
  const d = new Date();
  return d.toISOString().split("T")[0]; // "YYYY-MM-DD"
};
const getThisWeekRange = () => {
  const today = new Date();
  const day = today.getDay(); // 0=Sun, 1=Mon...
  const monday = new Date(today);
  monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
  return { from: monday.toISOString().split("T")[0], to: getTodayString() };
};
const getThisMonthRange = () => {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  return { from: first.toISOString().split("T")[0], to: getTodayString() };
};

// ─── CHART HELPERS ────────────────────────────────────────────────────────────
function getLast7DaysData(sessions) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i)); d.setHours(0, 0, 0, 0);
    const label = d.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
    const count = sessions.filter(s => { if (!s.timeIn) return false; const sd = s.timeIn.toDate ? s.timeIn.toDate() : new Date(s.timeIn); sd.setHours(0, 0, 0, 0); return sd.getTime() === d.getTime(); }).length;
    return { day: label, sessions: count };
  });
}
function getRoomUsageData(sessions, roomNames = FALLBACK_ROOMS) {
  const counts = Object.fromEntries(roomNames.map(r => [r, 0]));
  sessions.forEach(s => { if (s.roomName && counts[s.roomName] !== undefined) counts[s.roomName]++; });
  return Object.entries(counts).map(([name, value]) => ({ name, value })).filter(r => r.value > 0).sort((a, b) => b.value - a.value);
}
const BarTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return <div style={{ backgroundColor: BRAND.white, border: `1px solid ${BRAND.border}`, borderRadius: 8, padding: "8px 14px", fontSize: 13 }}><div style={{ fontWeight: "bold", color: BRAND.text, marginBottom: 2 }}>{label}</div><div style={{ color: BRAND.green }}>{payload[0].value} session{payload[0].value !== 1 ? "s" : ""}</div></div>;
};

// ─── ICONS ────────────────────────────────────────────────────────────────────
const Icon = ({ name, size = 18, color = "currentColor" }) => {
  const icons = {
    dashboard: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
    professors: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
    logs: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
    room: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    logout: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
    add: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
    download: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>,
    search: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
    close: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
    archive: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>,
    qr: <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"><rect x="3" y="3" width="5" height="5"/><rect x="16" y="3" width="5" height="5"/><rect x="3" y="16" width="5" height="5"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>,
  };
  return icons[name] || null;
};

// ─── STYLES ───────────────────────────────────────────────────────────────────
const S = {
  app: { display: "flex", height: "100vh", fontFamily: "Arial, sans-serif", backgroundColor: BRAND.bg, color: BRAND.text, overflow: "hidden", position: "relative" },
  sidebarOverlay: { position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.45)", zIndex: 200 },
  sidebar: (open) => ({ width: 260, minWidth: 260, backgroundColor: BRAND.green, display: "flex", flexDirection: "column", height: "100vh", boxShadow: "2px 0 12px rgba(26,107,42,0.15)", position: "fixed", top: 0, left: 0, zIndex: 300, transform: open ? "translateX(0)" : "translateX(-260px)", transition: "transform 0.25s ease" }),
  sidebarHeader: { padding: "20px 16px 16px", borderBottom: "1px solid rgba(255,255,255,0.12)", display: "flex", alignItems: "center", gap: 10 },
  sidebarLogo: { width: 38, height: 38, borderRadius: "50%", objectFit: "cover", border: "2px solid rgba(255,255,255,0.3)", flexShrink: 0 },
  sidebarTitle: { color: "#fff", fontWeight: "bold", fontSize: 13, lineHeight: 1.3 },
  sidebarSubtitle: { color: "rgba(255,255,255,0.6)", fontSize: 11 },
  sidebarNav: { flex: 1, padding: "14px 10px", display: "flex", flexDirection: "column", gap: 3 },
  navItem: (active) => ({ display: "flex", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 8, cursor: "pointer", backgroundColor: active ? "rgba(255,255,255,0.18)" : "transparent", color: active ? "#fff" : "rgba(255,255,255,0.75)", fontWeight: active ? "700" : "400", fontSize: 14, border: "none", width: "100%", textAlign: "left", transition: "all 0.15s", fontFamily: "Arial, sans-serif" }),
  sidebarFooter: { padding: "14px 10px", borderTop: "1px solid rgba(255,255,255,0.12)" },
  adminInfo: { display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderRadius: 8, marginBottom: 6 },
  adminAvatar: { width: 32, height: 32, borderRadius: "50%", backgroundColor: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: "bold", fontSize: 12, flexShrink: 0 },
  logoutBtn: { display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "9px 14px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.2)", backgroundColor: "transparent", color: "rgba(255,255,255,0.8)", fontSize: 13, cursor: "pointer", fontFamily: "Arial, sans-serif" },
  main: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  topbar: { backgroundColor: BRAND.white, borderBottom: `1px solid ${BRAND.border}`, padding: "0 20px", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", gap: 12 },
  hamburger: { background: "none", border: "none", cursor: "pointer", padding: 6, borderRadius: 6, display: "flex", flexDirection: "column", gap: 5, flexShrink: 0 },
  hamburgerLine: { width: 22, height: 2, backgroundColor: BRAND.green, borderRadius: 2, display: "block" },
  pageTitle: { fontSize: 18, fontWeight: "bold", color: BRAND.text },
  pageSubtitle: { fontSize: 11, color: BRAND.textMuted, marginTop: 1 },
  content: { flex: 1, overflowY: "auto", padding: "24px 20px" },
  statGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 14, marginBottom: 24 },
  statCard: { backgroundColor: BRAND.white, borderRadius: 12, padding: "18px 20px", border: `1px solid ${BRAND.border}`, boxShadow: "0 1px 4px rgba(0,0,0,0.04)" },
  statNumber: { fontSize: 30, fontWeight: "900", lineHeight: 1 },
  statLabel: { fontSize: 12, color: BRAND.textMuted, marginTop: 4 },
  statIcon: { fontSize: 20, marginBottom: 6 },
  chartsGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 18, marginBottom: 24 },
  chartCard: { backgroundColor: BRAND.white, borderRadius: 12, border: `1px solid ${BRAND.border}`, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", padding: "18px 20px" },
  chartTitle: { fontSize: 14, fontWeight: "bold", color: BRAND.text, marginBottom: 3 },
  chartSubtitle: { fontSize: 12, color: BRAND.textMuted, marginBottom: 16 },
  card: { backgroundColor: BRAND.white, borderRadius: 12, border: `1px solid ${BRAND.border}`, boxShadow: "0 1px 4px rgba(0,0,0,0.04)", overflow: "hidden" },
  cardHeader: { padding: "16px 20px", borderBottom: `1px solid ${BRAND.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: "bold", color: BRAND.text },
  btnPrimary: { backgroundColor: BRAND.green, color: "#fff", border: "none", borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: "bold", cursor: "pointer", fontFamily: "Arial, sans-serif", display: "inline-flex", alignItems: "center", gap: 6 },
  btnDanger: { backgroundColor: "transparent", color: BRAND.red, border: `1px solid ${BRAND.red}`, borderRadius: 6, padding: "5px 11px", fontSize: 12, fontWeight: "bold", cursor: "pointer", fontFamily: "Arial, sans-serif" },
  btnSuccess: { backgroundColor: "transparent", color: BRAND.green, border: `1px solid ${BRAND.green}`, borderRadius: 6, padding: "5px 11px", fontSize: 12, fontWeight: "bold", cursor: "pointer", fontFamily: "Arial, sans-serif" },
  btnOutline: { backgroundColor: "transparent", color: BRAND.green, border: `1px solid ${BRAND.border}`, borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: "bold", cursor: "pointer", fontFamily: "Arial, sans-serif" },
  btnSecondary: { backgroundColor: BRAND.greenLight, color: BRAND.green, border: `1px solid ${BRAND.greenMid}`, borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: "bold", cursor: "pointer", fontFamily: "Arial, sans-serif", display: "inline-flex", alignItems: "center", gap: 6 },
  input: { width: "100%", padding: "10px 14px", border: `1px solid ${BRAND.border}`, borderRadius: 8, fontSize: 14, fontFamily: "Arial, sans-serif", backgroundColor: BRAND.bg, color: BRAND.text, outline: "none", boxSizing: "border-box" },
  select: { width: "100%", padding: "10px 14px", border: `1px solid ${BRAND.border}`, borderRadius: 8, fontSize: 14, fontFamily: "Arial, sans-serif", backgroundColor: BRAND.bg, color: BRAND.text, outline: "none", boxSizing: "border-box" },
  label: { display: "block", fontSize: 13, fontWeight: "bold", color: BRAND.text, marginBottom: 6 },
  formGroup: { marginBottom: 18 },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { padding: "11px 16px", textAlign: "left", fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.06em", color: BRAND.textMuted, backgroundColor: BRAND.bg, borderBottom: `1px solid ${BRAND.border}` },
  td: { padding: "13px 16px", fontSize: 13, borderBottom: `1px solid ${BRAND.border}`, verticalAlign: "middle" },
  badgeActive: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: "#e8f5e9", color: "#2e7d32", fontSize: 12, fontWeight: "bold" },
  badgeBlocked: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: BRAND.redLight, color: BRAND.red, fontSize: 12, fontWeight: "bold" },
  badgeArchived: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: "#f3f4f6", color: "#6b7280", fontSize: 12, fontWeight: "bold" },
  badgeOccupied: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: BRAND.redLight, color: BRAND.red, fontSize: 12, fontWeight: "bold" },
  badgeUnoccupied: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: "#e8f5e9", color: "#2e7d32", fontSize: 12, fontWeight: "bold" },
  badgeCompleted: { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, backgroundColor: BRAND.greenLight, color: BRAND.green, fontSize: 12, fontWeight: "bold" },
  badgeRoom: { display: "inline-block", padding: "3px 10px", borderRadius: 20, backgroundColor: BRAND.greenLight, color: BRAND.green, fontSize: 12, fontWeight: "bold" },
  avatar: { width: 32, height: 32, borderRadius: "50%", backgroundColor: BRAND.greenLight, color: BRAND.green, fontWeight: "bold", fontSize: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  overlay: { position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, backdropFilter: "blur(2px)" },
  modal: { backgroundColor: BRAND.white, borderRadius: 14, width: "100%", maxWidth: 480, boxShadow: "0 20px 60px rgba(0,0,0,0.2)", overflow: "hidden", margin: "0 16px" },
  modalHeader: { backgroundColor: BRAND.green, padding: "16px 22px", display: "flex", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { color: "#fff", fontWeight: "bold", fontSize: 16 },
  modalBody: { padding: "22px 22px 8px" },
  modalFooter: { padding: "14px 22px", backgroundColor: BRAND.bg, borderTop: `1px solid ${BRAND.border}`, display: "flex", justifyContent: "flex-end", gap: 10 },
  confirmModal: { backgroundColor: BRAND.white, borderRadius: 14, width: "100%", maxWidth: 360, boxShadow: "0 20px 60px rgba(0,0,0,0.2)", overflow: "hidden", margin: "0 16px" },
  filterRow: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 },
  filterItem: { display: "flex", flexDirection: "column", gap: 4, minWidth: 150 },
  filterLabel: { fontSize: 11, fontWeight: "bold", color: BRAND.textMuted, textTransform: "uppercase", letterSpacing: "0.05em" },
  filterInput: { padding: "8px 12px", border: `1px solid ${BRAND.border}`, borderRadius: 8, fontSize: 13, fontFamily: "Arial, sans-serif", backgroundColor: BRAND.white, color: BRAND.text, outline: "none" },
  emptyState: { textAlign: "center", padding: "40px 24px", color: BRAND.textMuted, fontSize: 14 },
  // ✅ REVISION 1: Tab toggle styles
  tabToggle: { display: "flex", gap: 0, border: `1px solid ${BRAND.border}`, borderRadius: 8, overflow: "hidden" },
  tabBtn: (active) => ({ padding: "7px 18px", fontSize: 13, fontWeight: active ? "bold" : "normal", border: "none", cursor: "pointer", fontFamily: "Arial, sans-serif", backgroundColor: active ? BRAND.green : BRAND.white, color: active ? "#fff" : BRAND.textMuted, transition: "all 0.15s" }),
  // ✅ REVISION 3: Quick filter button styles
  quickFilterBtn: (active) => ({ padding: "6px 14px", fontSize: 12, fontWeight: active ? "bold" : "normal", borderRadius: 6, border: `1px solid ${active ? BRAND.green : BRAND.border}`, cursor: "pointer", fontFamily: "Arial, sans-serif", backgroundColor: active ? BRAND.green : BRAND.white, color: active ? "#fff" : BRAND.textMuted, transition: "all 0.15s" }),
};

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const navigate = useNavigate();
  const user = auth.currentUser;
  const [activeTab, setActiveTab] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 768);

  // Data state
  const [professors, setProfessors] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [activeRoomNames, setActiveRoomNames] = useState(FALLBACK_ROOMS);
  const [stats, setStats] = useState({ totalProfessors: 0, activeSessions: 0, sessionsToday: 0, archivedProfessors: 0 });

  // Loading state
  const [loadingProfs, setLoadingProfs] = useState(true);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingRooms, setLoadingRooms] = useState(true);

  // ✅ REVISION 1: Professor tab state (Active | Archived)
  const [profTab, setProfTab] = useState("active"); // "active" | "archived"

  // UI state
  const [searchProf, setSearchProf] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(null); // ✅ REVISION 1: replaces confirmDelete
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", department: "" });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(null);
  const [roomForm, setRoomForm] = useState({ name: "", description: "", floor: "" });
  const [roomFormError, setRoomFormError] = useState("");
  const [savingRoom, setSavingRoom] = useState(false);
  const [filterProf, setFilterProf] = useState("");
  const [filterRoom, setFilterRoom] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  // ✅ REVISION 2: Room management state
  const [confirmForceOut, setConfirmForceOut] = useState(null); // { room, session }
  const [showQRModal, setShowQRModal] = useState(null);         // room name string
  const [liveDurations, setLiveDurations] = useState({});       // { roomName: secondsElapsed }

  // ✅ REVISION 3: Quick filter state
  const [activeQuickFilter, setActiveQuickFilter] = useState("all");

  // ── Responsive ──────────────────────────────────────────────────────────
  useEffect(() => {
    const onResize = () => { const desktop = window.innerWidth >= 768; setIsDesktop(desktop); if (desktop) setSidebarOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Firestore via Repositories (Observer Pattern) ────────────────────────
  useEffect(() => {
    // ✅ REVISION 1: Subscribe to ALL professors (both active + archived)
    // We fetch all and filter in UI so both tabs work with one subscription
    const unsub = subscribeToProfessors((data) => {
      setProfessors(data);
      setLoadingProfs(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToRooms((data) => {
      setRooms(data);
      setLoadingRooms(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToActiveRoomNames((names) => {
      setActiveRoomNames(names);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToAllSessions((data) => {
      setSessions(data);
      setLoadingSessions(false);
    });
    return () => unsub();
  }, []);

  // ✅ REVISION 2: Live duration ticker — updates every second for occupied rooms
  useEffect(() => {
    const activeSessions = sessions.filter(s => s.status === "active");
    const interval = setInterval(() => {
      const updated = {};
      activeSessions.forEach(s => {
        if (s.timeIn) {
          const timeInMs = s.timeIn.toDate ? s.timeIn.toDate().getTime() : new Date(s.timeIn).getTime();
          updated[s.roomName] = Math.floor((Date.now() - timeInMs) / 1000);
        }
      });
      setLiveDurations(updated);
    }, 1000);
    return () => clearInterval(interval);
  }, [sessions]);

  // ── Stats ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    // ✅ REVISION 1: count archived instead of blocked for overview stat
    setStats({
      totalProfessors: professors.filter(p => !p.isArchived).length,
      archivedProfessors: professors.filter(p => p.isArchived).length,
      activeSessions: sessions.filter(s => s.status === "active").length,
      sessionsToday: sessions.filter(s => { if (!s.timeIn) return false; const d = s.timeIn.toDate ? s.timeIn.toDate() : new Date(s.timeIn); return d >= today; }).length,
    });
  }, [professors, sessions]);

  // ── Toast ────────────────────────────────────────────────────────────────
  const showToast = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  // ── Professor actions ─────────────────────────────────────────────────────
  async function handleAddProfessor() {
    setFormError("");
    if (!form.name.trim()) return setFormError("Full name is required.");
    if (!form.email.trim()) return setFormError("Email is required.");
    if (!form.email.endsWith("@neu.edu.ph")) return setFormError("Email must end with @neu.edu.ph.");
    if (!form.department) return setFormError("Please select a department.");
    setSaving(true);
    try {
      const exists = await professorExists(form.email);
      if (exists) { setFormError("A professor with this email already exists."); setSaving(false); return; }
      await addProfessor({ name: form.name, email: form.email, department: form.department });
      setShowAddModal(false);
      setForm({ name: "", email: "", department: "" });
      showToast("Professor added successfully!");
    } catch { setFormError("Failed to save. Please try again."); }
    setSaving(false);
  }

  async function handleToggleBlock(prof) {
    try {
      await toggleProfessorBlock(prof.id, prof.isBlocked);
      showToast(prof.isBlocked ? "Professor unblocked." : "Professor blocked.", prof.isBlocked ? "success" : "warning");
    } catch { showToast("Failed to update.", "error"); }
  }

  // ✅ REVISION 1: Archive/Unarchive instead of delete
  async function handleArchive(prof) {
    try {
      await archiveProfessor(prof.id, prof.isArchived);
      setConfirmArchive(null);
      showToast(prof.isArchived ? "Professor restored to active." : "Professor archived.", prof.isArchived ? "success" : "warning");
    } catch { showToast("Failed to update.", "error"); }
  }

  // ── Room actions ──────────────────────────────────────────────────────────
  async function handleAddRoom() {
    setRoomFormError("");
    if (!roomForm.name.trim()) return setRoomFormError("Room name is required.");
    setSavingRoom(true);
    try {
      const exists = await roomExists(roomForm.name);
      if (exists) { setRoomFormError("A room with this name already exists."); setSavingRoom(false); return; }
      await addRoom({ name: roomForm.name, description: roomForm.description, floor: roomForm.floor });
      setShowAddRoomModal(false);
      setRoomForm({ name: "", description: "", floor: "" });
      showToast("Room added successfully!");
    } catch { setRoomFormError("Failed to save. Please try again."); }
    setSavingRoom(false);
  }

  async function handleToggleRoom(room) {
    try {
      await toggleRoomStatus(room.id, room.isActive);
      showToast(room.isActive ? "Room deactivated." : "Room activated.", room.isActive ? "warning" : "success");
    } catch { showToast("Failed to update room.", "error"); }
  }

  async function handleDeleteRoom(room) {
    try {
      await deleteRoom(room.id);
      setConfirmDeleteRoom(null);
      showToast("Room removed.");
    } catch { showToast("Failed to delete room.", "error"); }
  }

  // ✅ REVISION 2: Force time out
  async function handleForceTimeOut(session, room) {
    try {
      const elapsed = liveDurations[room.name] ?? 0;
      await endSession(session.id, elapsed);
      await forceTimeOutRoom(room.id);
      setConfirmForceOut(null);
      showToast(`Force time out applied for ${room.name}.`, "warning");
    } catch { showToast("Failed to force time out.", "error"); }
  }

  async function handleLogout() { await signOut(auth); navigate("/"); }
  function goTab(tab) { setActiveTab(tab); if (!isDesktop) setSidebarOpen(false); }

  // ── REVISION 2: Derive active sessions by room ─────────────────────────
  const activeSessionsByRoom = {};
  sessions.filter(s => s.status === "active").forEach(s => {
    activeSessionsByRoom[s.roomName] = s;
  });

  // ── REVISION 1: Filtered professors by tab ────────────────────────────────
  const filteredProfs = professors.filter(p => {
    const isArchived = p.isArchived === true;
    if (profTab === "active" && isArchived) return false;
    if (profTab === "archived" && !isArchived) return false;
    const q = searchProf.toLowerCase();
    return p.name?.toLowerCase().includes(q) || p.email?.toLowerCase().includes(q) || p.department?.toLowerCase().includes(q);
  });

  // ── REVISION 3: Filtered sessions with quick filter logic ─────────────────
  const filteredSessions = sessions.filter(s => {
    if (filterProf && !s.professorEmail?.toLowerCase().includes(filterProf.toLowerCase()) && !s.professorName?.toLowerCase().includes(filterProf.toLowerCase())) return false;
    if (filterRoom && s.roomName !== filterRoom) return false;
    if (filterDateFrom) { const d = s.timeIn?.toDate ? s.timeIn.toDate() : new Date(s.timeIn); if (d < new Date(filterDateFrom)) return false; }
    if (filterDateTo) { const d = s.timeIn?.toDate ? s.timeIn.toDate() : new Date(s.timeIn); const to = new Date(filterDateTo); to.setHours(23, 59, 59); if (d > to) return false; }
    return true;
  });

  function applyQuickFilter(filter) {
    setActiveQuickFilter(filter);
    if (filter === "all") { setFilterDateFrom(""); setFilterDateTo(""); }
    else if (filter === "today") { const t = getTodayString(); setFilterDateFrom(t); setFilterDateTo(t); }
    else if (filter === "week") { const { from, to } = getThisWeekRange(); setFilterDateFrom(from); setFilterDateTo(to); }
    else if (filter === "month") { const { from, to } = getThisMonthRange(); setFilterDateFrom(from); setFilterDateTo(to); }
  }

  function handleManualDateChange(field, value) {
    setActiveQuickFilter(""); // deactivate quick filter highlight
    if (field === "from") setFilterDateFrom(value);
    else setFilterDateTo(value);
  }

  function handleClearFilters() {
    setFilterProf(""); setFilterRoom(""); setFilterDateFrom(""); setFilterDateTo(""); setActiveQuickFilter("all");
  }

  function handleExportCSV() {
    const rows = filteredSessions.map(s => ({ professor: s.professorName || "", email: s.professorEmail || "", room: s.roomName || "", timeIn: s.timeIn ? formatDate(s.timeIn) + " " + formatTime(s.timeIn) : "", timeOut: s.timeOut ? formatDate(s.timeOut) + " " + formatTime(s.timeOut) : "", duration: formatDuration(s.duration), status: s.status || "" }));
    downloadCSV(toCSV(rows, [{ label: "Professor", key: "professor" }, { label: "Email", key: "email" }, { label: "Room", key: "room" }, { label: "Time In", key: "timeIn" }, { label: "Time Out", key: "timeOut" }, { label: "Duration", key: "duration" }, { label: "Status", key: "status" }]), `neu-lab-sessions-${Date.now()}.csv`);
  }

  // ✅ REVISION 2: QR download — kept from original, used in Room QR modal
  function downloadQR(room) {
    const qrCanvas = document.getElementById(`qr-modal-canvas-${room}`);
    if (!qrCanvas) return;

    // Create a composite canvas: QR + room name label
    const padding = 24;
    const labelHeight = 48;
    const composite = document.createElement("canvas");
    composite.width = qrCanvas.width + padding * 2;
    composite.height = qrCanvas.height + padding * 2 + labelHeight;

    const ctx = composite.getContext("2d");

    // White background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, composite.width, composite.height);

    // Draw QR centered with padding
    ctx.drawImage(qrCanvas, padding, padding);

    // Draw room name below QR
    ctx.fillStyle = "#1A6B2A";
    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText(room, composite.width / 2, qrCanvas.height + padding + labelHeight - 8);

    // Download
    const a = document.createElement("a");
    a.href = composite.toDataURL("image/png");
    a.download = `QR-${room}.png`;
    a.click();
  }

  const barData = getLast7DaysData(sessions);
  const pieData = getRoomUsageData(sessions, activeRoomNames);
  // ✅ REVISION 1: Badge now shows archived count (more actionable than blocked)
  const navBadges = { professors: professors.filter(p => p.isArchived).length, logs: sessions.filter(s => s.status === "active").length };
  const sidebarEffectiveOpen = isDesktop ? true : sidebarOpen;

  // ── SECTIONS ──────────────────────────────────────────────────────────────
  const renderOverview = () => (
    <div>
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 22, fontWeight: "900", color: BRAND.text }}>Dashboard Overview</div>
        <div style={{ fontSize: 13, color: BRAND.textMuted, marginTop: 2 }}>Welcome back, {user?.displayName || "Admin"}.</div>
      </div>
      <div style={S.statGrid}>
        {[
          { icon: "👥", label: "Active Professors", value: stats.totalProfessors, color: BRAND.green },
          { icon: "🟢", label: "Active Sessions Now", value: stats.activeSessions, color: "#2196F3" },
          { icon: "📅", label: "Sessions Today", value: stats.sessionsToday, color: "#FF9800" },
          { icon: "📦", label: "Archived Professors", value: stats.archivedProfessors, color: "#6b7280" },
        ].map(stat => (
          <div key={stat.label} style={S.statCard}>
            <div style={S.statIcon}>{stat.icon}</div>
            <div style={{ ...S.statNumber, color: stat.color }}>{stat.value}</div>
            <div style={S.statLabel}>{stat.label}</div>
          </div>
        ))}
      </div>
      <div style={S.chartsGrid}>
        <div style={S.chartCard}>
          <div style={S.chartTitle}>📊 Sessions This Week</div>
          <div style={S.chartSubtitle}>Daily session count — last 7 days</div>
          {sessions.length === 0 ? <div style={{ ...S.emptyState, padding: "28px 0" }}>No session data yet.</div> : (
            <ResponsiveContainer width="100%" height={195}>
              <BarChart data={barData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={BRAND.border} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: BRAND.textMuted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: BRAND.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<BarTooltip />} cursor={{ fill: BRAND.greenLight }} />
                <Bar dataKey="sessions" fill={BRAND.green} radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div style={S.chartCard}>
          <div style={S.chartTitle}>🏫 Room Usage Breakdown</div>
          <div style={S.chartSubtitle}>Total sessions per laboratory room</div>
          {pieData.length === 0 ? <div style={{ ...S.emptyState, padding: "28px 0" }}>No session data yet.</div> : (
            <ResponsiveContainer width="100%" height={195}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="45%" innerRadius={48} outerRadius={75} dataKey="value" nameKey="name" paddingAngle={3}>
                  {pieData.map((entry, i) => <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(val, name) => [`${val} sessions`, name]} contentStyle={{ borderRadius: 8, fontSize: 12, border: `1px solid ${BRAND.border}` }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      <div style={S.card}>
        <div style={S.cardHeader}>
          <div><div style={S.cardTitle}>Recent Sessions</div><div style={{ fontSize: 12, color: BRAND.textMuted, marginTop: 2 }}>Last 10 lab sessions</div></div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={S.table}>
            <thead><tr>{["Professor", "Room", "Time In", "Duration", "Status"].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
            <tbody>
              {sessions.length === 0 ? <tr><td colSpan={5} style={S.emptyState}>No sessions recorded yet.</td></tr>
                : sessions.slice(0, 10).map(s => (
                  <tr key={s.id} onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.bg} onMouseLeave={e => e.currentTarget.style.backgroundColor = ""}>
                    <td style={S.td}><div style={{ display: "flex", alignItems: "center", gap: 9 }}><div style={S.avatar}>{getInitials(s.professorName)}</div><div><div style={{ fontWeight: "600" }}>{s.professorName || "—"}</div><div style={{ fontSize: 11, color: BRAND.textMuted }}>{s.professorEmail}</div></div></div></td>
                    <td style={S.td}><span style={S.badgeRoom}>{s.roomName}</span></td>
                    <td style={S.td}><div>{formatDate(s.timeIn)}</div><div style={{ fontSize: 11, color: BRAND.textMuted }}>{formatTime(s.timeIn)}</div></td>
                    <td style={S.td}>{formatDuration(s.duration)}</td>
                    <td style={S.td}><span style={s.status === "active" ? S.badgeActive : S.badgeCompleted}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: s.status === "active" ? "#4caf50" : BRAND.green, display: "inline-block" }}></span>{s.status === "active" ? "Active" : "Completed"}</span></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // ✅ REVISION 1: Professor Management with Active | Archived tabs
  const renderProfessors = () => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <div><div style={{ fontSize: 22, fontWeight: "900", color: BRAND.text }}>Professor Management</div><div style={{ fontSize: 13, color: BRAND.textMuted, marginTop: 2 }}>Manage faculty access for all university laboratories.</div></div>
        <button style={S.btnPrimary} onClick={() => { setForm({ name: "", email: "", department: "" }); setFormError(""); setShowAddModal(true); }}><Icon name="add" size={15} color="#fff" /> Add Professor</button>
      </div>
      <div style={S.card}>
        <div style={S.cardHeader}>
          {/* Search */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${BRAND.border}`, borderRadius: 8, padding: "7px 12px", backgroundColor: BRAND.bg, flex: 1, maxWidth: 320 }}>
            <Icon name="search" size={14} color={BRAND.textMuted} />
            <input style={{ border: "none", background: "transparent", outline: "none", fontSize: 13, fontFamily: "Arial, sans-serif", flex: 1, color: BRAND.text }} placeholder="Search by name, email, or department..." value={searchProf} onChange={e => setSearchProf(e.target.value)} />
          </div>
          {/* ✅ REVISION 1: Tab toggle */}
          <div style={S.tabToggle}>
            <button style={S.tabBtn(profTab === "active")} onClick={() => setProfTab("active")}>Active ({professors.filter(p => !p.isArchived).length})</button>
            <button style={S.tabBtn(profTab === "archived")} onClick={() => setProfTab("archived")}>Archived ({professors.filter(p => p.isArchived).length})</button>
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={S.table}>
            <thead>
              <tr>
                {["Full Name", "NEU Email", "Department", "Status", "Date Added", "Actions"].map(h => (
                  <th key={h} style={{ ...S.th, textAlign: h === "Actions" ? "right" : "left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingProfs ? <tr><td colSpan={6} style={S.emptyState}>Loading professors...</td></tr>
                : filteredProfs.length === 0 ? <tr><td colSpan={6} style={S.emptyState}>{profTab === "archived" ? "No archived professors." : "No professors found."}</td></tr>
                : filteredProfs.map(p => (
                  <tr key={p.id} onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.bg} onMouseLeave={e => e.currentTarget.style.backgroundColor = ""}>
                    <td style={S.td}><div style={{ display: "flex", alignItems: "center", gap: 9 }}><div style={{ ...S.avatar, opacity: p.isArchived ? 0.5 : 1 }}>{getInitials(p.name)}</div><span style={{ fontWeight: "600", color: p.isArchived ? BRAND.textMuted : BRAND.text }}>{p.name}</span></div></td>
                    <td style={{ ...S.td, color: p.isArchived ? BRAND.textMuted : BRAND.green }}>{p.email}</td>
                    <td style={S.td}><span style={S.badgeRoom}>{p.department}</span></td>
                    <td style={S.td}>
                      {/* ✅ REVISION 1: Show "Archived" badge for archived profs */}
                      {p.isArchived
                        ? <span style={S.badgeArchived}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "#9ca3af", display: "inline-block" }}></span>Archived</span>
                        : <span style={p.isBlocked ? S.badgeBlocked : S.badgeActive}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: p.isBlocked ? BRAND.red : "#4caf50", display: "inline-block" }}></span>{p.isBlocked ? "Blocked" : "Active"}</span>
                      }
                    </td>
                    <td style={{ ...S.td, color: BRAND.textMuted }}>{formatDate(p.createdAt)}</td>
                    <td style={{ ...S.td, textAlign: "right" }}>
                      <div style={{ display: "flex", gap: 7, justifyContent: "flex-end" }}>
                        {/* ✅ REVISION 1: Archive tab shows Unarchive; Active tab shows Block + Archive */}
                        {profTab === "archived" ? (
                          <button style={S.btnSuccess} onClick={() => setConfirmArchive(p)}>Unarchive</button>
                        ) : (
                          <>
                            <button style={p.isBlocked ? S.btnSuccess : S.btnDanger} onClick={() => handleToggleBlock(p)}>{p.isBlocked ? "Unblock" : "Block"}</button>
                            <button style={{ ...S.btnDanger, display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px" }} onClick={() => setConfirmArchive(p)} title="Archive">
                              <Icon name="archive" size={13} color={BRAND.red} /> Archive
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // ✅ REVISION 2: Room Management full redesign
  const renderRooms = () => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <div><div style={{ fontSize: 22, fontWeight: "900", color: BRAND.text }}>Room Management</div><div style={{ fontSize: 13, color: BRAND.textMuted, marginTop: 2 }}>Manage laboratory rooms available for booking.</div></div>
        <button style={S.btnPrimary} onClick={() => { setRoomForm({ name: "", description: "", floor: "" }); setRoomFormError(""); setShowAddRoomModal(true); }}><Icon name="add" size={15} color="#fff" /> Add Room</button>
      </div>
      <div style={S.card}>
        <div style={S.cardHeader}>
          <div style={S.cardTitle}>All Rooms</div>
          <div style={{ fontSize: 12, color: BRAND.textMuted }}>
            {rooms.length} room{rooms.length !== 1 ? "s" : ""} total · {Object.keys(activeSessionsByRoom).length} occupied
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={S.table}>
            {/* ✅ REVISION 2: New columns — removed "Date Added", added "Duration" */}
            <thead><tr>{["Room Name", "Description", "Floor / Location", "Status", "Duration", "Actions"].map(h => <th key={h} style={{ ...S.th, textAlign: h === "Actions" ? "right" : "left" }}>{h}</th>)}</tr></thead>
            <tbody>
              {loadingRooms ? <tr><td colSpan={6} style={S.emptyState}>Loading rooms...</td></tr>
                : rooms.length === 0 ? <tr><td colSpan={6} style={S.emptyState}>No rooms added yet. Click "+ Add Room" to get started.</td></tr>
                : rooms.map(r => {
                  const activeSession = activeSessionsByRoom[r.name];
                  const isOccupied = !!activeSession;
                  const elapsedSec = liveDurations[r.name];

                  return (
                    <tr key={r.id} onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.bg} onMouseLeave={e => e.currentTarget.style.backgroundColor = ""}>
                      <td style={S.td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                          <div style={{ ...S.avatar, backgroundColor: isOccupied ? BRAND.redLight : BRAND.greenLight, color: isOccupied ? BRAND.red : BRAND.green }}>
                            <Icon name="room" size={14} color={isOccupied ? BRAND.red : BRAND.green} />
                          </div>
                          <div>
                            <span style={{ fontWeight: "700", fontSize: 14 }}>{r.name}</span>
                            {isOccupied && <div style={{ fontSize: 11, color: BRAND.textMuted, marginTop: 1 }}>{activeSession.professorName}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ ...S.td, color: BRAND.textMuted }}>{r.description || "—"}</td>
                      <td style={{ ...S.td, color: BRAND.textMuted }}>{r.floor || "—"}</td>
                      {/* ✅ REVISION 2: Occupied/Unoccupied status derived from sessions */}
                      <td style={S.td}>
                        {isOccupied
                          ? <span style={S.badgeOccupied}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: BRAND.red, display: "inline-block" }}></span>Occupied</span>
                          : <span style={S.badgeUnoccupied}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "#4caf50", display: "inline-block" }}></span>Unoccupied</span>
                        }
                      </td>
                      {/* ✅ REVISION 2: Live duration column */}
                      <td style={{ ...S.td, fontFamily: "monospace", fontSize: 13, color: isOccupied ? BRAND.red : BRAND.textMuted }}>
                        {isOccupied && elapsedSec !== undefined ? formatDuration(elapsedSec) : "—"}
                      </td>
                      {/* ✅ REVISION 2: Context-aware actions */}
                      <td style={{ ...S.td, textAlign: "right" }}>
                        <div style={{ display: "flex", gap: 7, justifyContent: "flex-end" }}>
                          {isOccupied && (
                            <button style={S.btnDanger} onClick={() => setConfirmForceOut({ room: r, session: activeSession })}>Force Time Out</button>
                          )}
                          <button style={S.btnSuccess} onClick={() => setShowQRModal(r.name)}>View QR</button>
                          <button style={r.isActive ? S.btnDanger : { ...S.btnDanger, color: BRAND.green, borderColor: BRAND.green }} onClick={() => handleToggleRoom(r)}>
                            {r.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // ✅ REVISION 3: Lab Usage Logs with Quick Filter Buttons
  const renderLogs = () => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <div><div style={{ fontSize: 22, fontWeight: "900", color: BRAND.text }}>Lab Usage Logs</div><div style={{ fontSize: 13, color: BRAND.textMuted, marginTop: 2 }}>All recorded laboratory sessions.</div></div>
        <button style={S.btnSecondary} onClick={handleExportCSV}><Icon name="download" size={14} color={BRAND.green} /> Export CSV</button>
      </div>
      <div style={{ ...S.card, marginBottom: 18, padding: "16px 18px" }}>

        {/* ✅ REVISION 3: Quick filter buttons row */}
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          {[
            { key: "all", label: "All" },
            { key: "today", label: "Today" },
            { key: "week", label: "This Week" },
            { key: "month", label: "This Month" },
          ].map(f => (
            <button key={f.key} style={S.quickFilterBtn(activeQuickFilter === f.key)} onClick={() => applyQuickFilter(f.key)}>{f.label}</button>
          ))}
        </div>

        <div style={S.filterRow}>
          <div style={S.filterItem}><span style={S.filterLabel}>Professor</span><input style={S.filterInput} placeholder="Name or email..." value={filterProf} onChange={e => setFilterProf(e.target.value)} /></div>
          <div style={S.filterItem}><span style={S.filterLabel}>Room</span><select style={S.filterInput} value={filterRoom} onChange={e => setFilterRoom(e.target.value)}><option value="">All Rooms</option>{activeRoomNames.map(r => <option key={r} value={r}>{r}</option>)}</select></div>
          <div style={S.filterItem}><span style={S.filterLabel}>Date From</span><input type="date" style={S.filterInput} value={filterDateFrom} onChange={e => handleManualDateChange("from", e.target.value)} /></div>
          <div style={S.filterItem}><span style={S.filterLabel}>Date To</span><input type="date" style={S.filterInput} value={filterDateTo} onChange={e => handleManualDateChange("to", e.target.value)} /></div>
          <div style={{ display: "flex", alignItems: "flex-end" }}><button style={S.btnOutline} onClick={handleClearFilters}>Clear</button></div>
        </div>
        <div style={{ fontSize: 12, color: BRAND.textMuted }}>Showing {filteredSessions.length} of {sessions.length} sessions</div>
      </div>
      <div style={S.card}>
        <div style={{ overflowX: "auto" }}>
          <table style={S.table}>
            <thead><tr>{["Professor", "Room", "Time In", "Time Out", "Duration", "Status"].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
            <tbody>
              {loadingSessions ? <tr><td colSpan={6} style={S.emptyState}>Loading sessions...</td></tr>
                : filteredSessions.length === 0 ? <tr><td colSpan={6} style={S.emptyState}>No sessions found matching filters.</td></tr>
                : filteredSessions.map(s => (
                  <tr key={s.id} onMouseEnter={e => e.currentTarget.style.backgroundColor = BRAND.bg} onMouseLeave={e => e.currentTarget.style.backgroundColor = ""}>
                    <td style={S.td}><div style={{ display: "flex", alignItems: "center", gap: 9 }}><div style={S.avatar}>{getInitials(s.professorName)}</div><div><div style={{ fontWeight: "600" }}>{s.professorName || "—"}</div><div style={{ fontSize: 11, color: BRAND.textMuted }}>{s.professorEmail}</div></div></div></td>
                    <td style={S.td}><span style={S.badgeRoom}>{s.roomName}</span></td>
                    <td style={S.td}><div>{formatDate(s.timeIn)}</div><div style={{ fontSize: 11, color: BRAND.textMuted }}>{formatTime(s.timeIn)}</div></td>
                    <td style={S.td}><div>{s.timeOut ? formatDate(s.timeOut) : "—"}</div><div style={{ fontSize: 11, color: BRAND.textMuted }}>{s.timeOut ? formatTime(s.timeOut) : ""}</div></td>
                    <td style={S.td}>{formatDuration(s.duration)}</td>
                    <td style={S.td}><span style={s.status === "active" ? S.badgeActive : S.badgeCompleted}><span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: s.status === "active" ? "#4caf50" : BRAND.green, display: "inline-block" }}></span>{s.status === "active" ? "Active" : "Completed"}</span></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // ── RENDER ────────────────────────────────────────────────────────────────
  return (
    <div style={S.app}>
      {!isDesktop && sidebarOpen && <div style={S.sidebarOverlay} onClick={() => setSidebarOpen(false)} />}

      <aside style={S.sidebar(sidebarEffectiveOpen)}>
        <div style={S.sidebarHeader}>
          <img src="/neulogo.png" alt="NEU" style={S.sidebarLogo} onError={e => e.target.style.display = "none"} />
          <div><div style={S.sidebarTitle}>NEU Lab Log System</div><div style={S.sidebarSubtitle}>Admin Panel</div></div>
        </div>
        <nav style={S.sidebarNav}>
          {/* ✅ REVISION 4: QR Code Generator entry removed */}
          {[
            { id: "overview", label: "Dashboard", icon: "dashboard" },
            { id: "professors", label: "Professor Management", icon: "professors", badge: navBadges.professors },
            { id: "rooms", label: "Room Management", icon: "room" },
            { id: "logs", label: "Lab Usage Logs", icon: "logs", badge: navBadges.logs },
          ].map(item => (
            <button key={item.id} style={S.navItem(activeTab === item.id)} onClick={() => goTab(item.id)}
              onMouseEnter={e => { if (activeTab !== item.id) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.1)"; }}
              onMouseLeave={e => { if (activeTab !== item.id) e.currentTarget.style.backgroundColor = "transparent"; }}>
              <Icon name={item.icon} size={16} color={activeTab === item.id ? "#fff" : "rgba(255,255,255,0.75)"} />
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.badge > 0 && <span style={{ backgroundColor: "rgba(255,255,255,0.25)", color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: "bold", padding: "1px 7px" }}>{item.badge}</span>}
            </button>
          ))}
        </nav>
        <div style={S.sidebarFooter}>
          <div style={S.adminInfo}>
            <div style={S.adminAvatar}>{getInitials(user?.displayName || "Admin")}</div>
            <div><div style={{ color: "#fff", fontSize: 13, fontWeight: "bold", lineHeight: 1.3 }}>{user?.displayName || "Admin"}</div><div style={{ color: "rgba(255,255,255,0.55)", fontSize: 11 }}>System Administrator</div></div>
          </div>
          <button style={S.logoutBtn} onClick={handleLogout}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}>
            <Icon name="logout" size={14} color="rgba(255,255,255,0.8)" /> Sign Out
          </button>
        </div>
      </aside>

      <main style={{ ...S.main, marginLeft: isDesktop ? 260 : 0 }}>
        <div style={S.topbar}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {!isDesktop && (
              <button style={S.hamburger} onClick={() => setSidebarOpen(o => !o)} aria-label="Toggle menu">
                <span style={S.hamburgerLine} /><span style={S.hamburgerLine} /><span style={S.hamburgerLine} />
              </button>
            )}
            <div>
              {/* ✅ REVISION 4: "qr" removed from title map */}
              <div style={S.pageTitle}>{{ overview: "Dashboard", professors: "Professor Management", rooms: "Room Management", logs: "Lab Usage Logs" }[activeTab]}</div>
              <div style={S.pageSubtitle}>New Era University — College of Computing Studies</div>
            </div>
          </div>
          <div style={{ fontSize: 11, color: BRAND.textMuted, textAlign: "right", flexShrink: 0 }}>
            {new Date().toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}
          </div>
        </div>

        <div style={S.content}>
          {activeTab === "overview" && renderOverview()}
          {activeTab === "professors" && renderProfessors()}
          {activeTab === "rooms" && renderRooms()}
          {activeTab === "logs" && renderLogs()}
          {/* ✅ REVISION 4: {activeTab === "qr" && renderQR()} removed */}
        </div>
      </main>

      {/* ADD PROFESSOR MODAL */}
      {showAddModal && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setShowAddModal(false); }}>
          <div style={S.modal}>
            <div style={S.modalHeader}><span style={S.modalTitle}>Add New Professor</span><button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setShowAddModal(false)}><Icon name="close" size={19} color="#fff" /></button></div>
            <div style={S.modalBody}>
              <div style={S.formGroup}><label style={S.label}>Full Name</label><input style={S.input} placeholder="e.g. Dr. Jane Dela Cruz" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div style={S.formGroup}><label style={S.label}>NEU Email (@neu.edu.ph)</label><input style={S.input} type="email" placeholder="jdelacruz@neu.edu.ph" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
              <div style={S.formGroup}><label style={S.label}>Department</label><select style={S.select} value={form.department} onChange={e => setForm({ ...form, department: e.target.value })}><option value="">Select Department</option>{DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}</select></div>
              {formError && <div style={{ backgroundColor: BRAND.redLight, color: BRAND.red, padding: "10px 14px", borderRadius: 8, fontSize: 13, marginBottom: 8 }}>⚠️ {formError}</div>}
            </div>
            <div style={S.modalFooter}><button style={S.btnOutline} onClick={() => setShowAddModal(false)}>Cancel</button><button style={{ ...S.btnPrimary, opacity: saving ? 0.7 : 1 }} onClick={handleAddProfessor} disabled={saving}>{saving ? "Saving..." : "Save Professor"}</button></div>
          </div>
        </div>
      )}

      {/* ADD ROOM MODAL */}
      {showAddRoomModal && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setShowAddRoomModal(false); }}>
          <div style={S.modal}>
            <div style={S.modalHeader}><span style={S.modalTitle}>Add New Room</span><button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setShowAddRoomModal(false)}><Icon name="close" size={19} color="#fff" /></button></div>
            <div style={S.modalBody}>
              <div style={S.formGroup}><label style={S.label}>Room Name <span style={{ color: BRAND.red }}>*</span></label><input style={S.input} placeholder="e.g. M101" value={roomForm.name} onChange={e => setRoomForm({ ...roomForm, name: e.target.value })} /></div>
              <div style={S.formGroup}><label style={S.label}>Description</label><input style={S.input} placeholder="e.g. Computer Laboratory" value={roomForm.description} onChange={e => setRoomForm({ ...roomForm, description: e.target.value })} /></div>
              <div style={S.formGroup}><label style={S.label}>Floor / Location</label><input style={S.input} placeholder="e.g. 2nd Floor, Building M" value={roomForm.floor} onChange={e => setRoomForm({ ...roomForm, floor: e.target.value })} /></div>
              {roomFormError && <div style={{ backgroundColor: BRAND.redLight, color: BRAND.red, padding: "10px 14px", borderRadius: 8, fontSize: 13, marginBottom: 8 }}>⚠️ {roomFormError}</div>}
            </div>
            <div style={S.modalFooter}><button style={S.btnOutline} onClick={() => setShowAddRoomModal(false)}>Cancel</button><button style={{ ...S.btnPrimary, opacity: savingRoom ? 0.7 : 1 }} onClick={handleAddRoom} disabled={savingRoom}>{savingRoom ? "Saving..." : "Save Room"}</button></div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE ROOM MODAL */}
      {confirmDeleteRoom && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setConfirmDeleteRoom(null); }}>
          <div style={S.confirmModal}>
            <div style={{ ...S.modalHeader, backgroundColor: BRAND.red }}><span style={S.modalTitle}>Remove Room</span><button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setConfirmDeleteRoom(null)}><Icon name="close" size={19} color="#fff" /></button></div>
            <div style={{ padding: "22px", fontSize: 14, color: BRAND.text, lineHeight: 1.6 }}>Are you sure you want to remove <strong>{confirmDeleteRoom.name}</strong>? This cannot be undone. Existing session logs will not be affected.</div>
            <div style={S.modalFooter}><button style={S.btnOutline} onClick={() => setConfirmDeleteRoom(null)}>Cancel</button><button style={{ ...S.btnPrimary, backgroundColor: BRAND.red }} onClick={() => handleDeleteRoom(confirmDeleteRoom)}>Yes, Remove</button></div>
          </div>
        </div>
      )}

      {/* ✅ REVISION 1: CONFIRM ARCHIVE / UNARCHIVE PROFESSOR MODAL */}
      {confirmArchive && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setConfirmArchive(null); }}>
          <div style={S.confirmModal}>
            <div style={{ ...S.modalHeader, backgroundColor: confirmArchive.isArchived ? BRAND.green : "#6b7280" }}>
              <span style={S.modalTitle}>{confirmArchive.isArchived ? "Restore Professor" : "Archive Professor"}</span>
              <button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setConfirmArchive(null)}><Icon name="close" size={19} color="#fff" /></button>
            </div>
            <div style={{ padding: "22px", fontSize: 14, color: BRAND.text, lineHeight: 1.6 }}>
              {confirmArchive.isArchived
                ? <>Are you sure you want to restore <strong>{confirmArchive.name}</strong>? They will regain the ability to log in.</>
                : <>Are you sure you want to archive <strong>{confirmArchive.name}</strong>? They will no longer be able to log in. Their session history is preserved.</>
              }
            </div>
            <div style={S.modalFooter}>
              <button style={S.btnOutline} onClick={() => setConfirmArchive(null)}>Cancel</button>
              <button style={{ ...S.btnPrimary, backgroundColor: confirmArchive.isArchived ? BRAND.green : "#6b7280" }} onClick={() => handleArchive(confirmArchive)}>
                {confirmArchive.isArchived ? "Yes, Restore" : "Yes, Archive"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ REVISION 2: FORCE TIME OUT CONFIRMATION MODAL */}
      {confirmForceOut && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setConfirmForceOut(null); }}>
          <div style={S.confirmModal}>
            <div style={{ ...S.modalHeader, backgroundColor: BRAND.red }}>
              <span style={S.modalTitle}>Force Time Out</span>
              <button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setConfirmForceOut(null)}><Icon name="close" size={19} color="#fff" /></button>
            </div>
            <div style={{ padding: "22px", fontSize: 14, color: BRAND.text, lineHeight: 1.6 }}>
              Force end session for <strong>{confirmForceOut.session.professorName}</strong> in <strong>{confirmForceOut.room.name}</strong>? This will immediately end their active session.
            </div>
            <div style={S.modalFooter}>
              <button style={S.btnOutline} onClick={() => setConfirmForceOut(null)}>Cancel</button>
              <button style={{ ...S.btnPrimary, backgroundColor: BRAND.red }} onClick={() => handleForceTimeOut(confirmForceOut.session, confirmForceOut.room)}>Yes, Force Time Out</button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ REVISION 2: QR MODAL (replaces old QR Generator page) */}
      {showQRModal && (
        <div style={S.overlay} onClick={e => { if (e.target === e.currentTarget) setShowQRModal(null); }}>
          <div style={{ ...S.confirmModal, maxWidth: 320 }}>
            <div style={S.modalHeader}>
              <span style={S.modalTitle}>QR Code — {showQRModal}</span>
              <button style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => setShowQRModal(null)}><Icon name="close" size={19} color="#fff" /></button>
            </div>
            <div style={{ padding: "24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              <div style={{ padding: 12, backgroundColor: "#fff", border: `2px solid ${BRAND.greenMid}`, borderRadius: 10 }}>
                <QRCodeCanvas
                  id={`qr-modal-canvas-${showQRModal}`}
                  value={`${window.location.origin}/time-in#${encodeURIComponent(showQRModal)}`}
                  size={160}
                  fgColor={BRAND.green}
                  bgColor="#ffffff"
                  level="H"
                />
              </div>
              {/* Room name label */}
              <div style={{ fontSize: 20, fontWeight: "900", color: BRAND.green, letterSpacing: 2, textAlign: "center" }}>
                {showQRModal}
              </div>

              {/* QR URL — smaller, below room name */}
              <div style={{ fontSize: 10, color: BRAND.textMuted, textAlign: "center", wordBreak: "break-all", maxWidth: 240 }}>
                {`${window.location.origin}/time-in#${encodeURIComponent(showQRModal)}`}
              </div>
            </div>
            <div style={S.modalFooter}>
              <button style={S.btnOutline} onClick={() => setShowQRModal(null)}>Close</button>
              <button style={S.btnSecondary} onClick={() => downloadQR(showQRModal)}><Icon name="download" size={13} color={BRAND.green} /> Download PNG</button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 9999, backgroundColor: toast.type === "error" ? BRAND.red : toast.type === "warning" ? "#FF9800" : BRAND.green, color: "#fff", padding: "12px 20px", borderRadius: 10, boxShadow: "0 4px 20px rgba(0,0,0,0.2)", fontSize: 14, fontWeight: "bold", animation: "slideUp 0.3s ease" }}>
          {toast.msg}
        </div>
      )}

      <style>{`
        @keyframes slideUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        *{box-sizing:border-box}
        ::-webkit-scrollbar{width:6px;height:6px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${BRAND.greenMid};border-radius:3px}
      `}</style>
    </div>
  );
}