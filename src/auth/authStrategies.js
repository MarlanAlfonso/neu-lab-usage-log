// ============================================================
// src/auth/authStrategies.js
// DESIGN PATTERN: Strategy Pattern
//
// REVISION 1 CHANGES:
//   ~ professor strategy: added isArchived check
//     Archived professors receive "denied" — same as non-existent
// ============================================================

import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../firebase";

export const authStrategies = {

  // ── Admin Strategy ────────────────────────────────────────
  admin: async (user) => {
    const snap = await getDoc(doc(db, "admins", user.email));
    if (!snap.exists()) return "denied";
    return "ok";
  },

  // ── Professor Strategy ────────────────────────────────────
  professor: async (user) => {
    const q = query(
      collection(db, "professors"),
      where("email", "==", user.email)
    );
    const snap = await getDocs(q);
    if (snap.empty) return "denied";

    const data = snap.docs[0].data();

    // ✅ REVISION 1: Archived professors cannot log in
    // Checked before isBlocked — archived takes precedence
    if (data.isArchived) return "denied";

    if (data.isBlocked) return "blocked";

    return "ok";
  },

  // ── Future roles go here ──────────────────────────────────
  // moderator: async (user) => { ... }

};