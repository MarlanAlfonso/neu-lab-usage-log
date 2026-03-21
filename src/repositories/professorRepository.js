// ============================================================
// src/repositories/professorRepository.js
// DESIGN PATTERN: Repository Pattern + Observer Pattern
//
// REVISION 1 CHANGES:
//   + archiveProfessor(professorId, currentArchivedStatus)
//   ~ subscribeToProfessors() — now accepts showArchived param
//
// REVISION 2 (Admin Preview):
//   + addAdminAsTemporaryProfessor(user)
//   + removeAdminTemporaryProfessor(email)
// ============================================================

import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  getDocs,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

const PROFESSORS = "professors";

/**
 * Adds a new professor to the system.
 * @param {Object} data - { name, email, department }
 * @returns {Promise<DocumentReference>}
 */
export const addProfessor = async ({ name, email, department }) => {
  return await addDoc(collection(db, PROFESSORS), {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    department,
    isBlocked: false,
    isArchived: false,
    createdAt: serverTimestamp(),
  });
};

/**
 * Checks if a professor with the given email already exists.
 * @param {string} email
 * @returns {Promise<boolean>}
 */
export const professorExists = async (email) => {
  const q = query(
    collection(db, PROFESSORS),
    where("email", "==", email.trim().toLowerCase())
  );
  const snap = await getDocs(q);
  return !snap.empty;
};

/**
 * Gets a single professor's data by email.
 * @param {string} email
 * @returns {Promise<Object|null>}
 */
export const getProfessorByEmail = async (email) => {
  const q = query(
    collection(db, PROFESSORS),
    where("email", "==", email)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
};

/**
 * Toggles a professor's blocked status.
 * @param {string} professorId
 * @param {boolean} currentBlockedStatus
 */
export const toggleProfessorBlock = async (professorId, currentBlockedStatus) => {
  await updateDoc(doc(db, PROFESSORS, professorId), {
    isBlocked: !currentBlockedStatus,
  });
};

/**
 * Toggles a professor's archived status.
 * Archived professors cannot log in (enforced in authStrategies.js).
 * Session history is fully preserved — no data is deleted.
 *
 * @param {string} professorId - Firestore document ID
 * @param {boolean} currentArchivedStatus - current isArchived value
 */
export const archiveProfessor = async (professorId, currentArchivedStatus) => {
  await updateDoc(doc(db, PROFESSORS, professorId), {
    isArchived: !currentArchivedStatus,
  });
};

/**
 * Subscribes to the professors list in real-time.
 *
 * @param {function} callback - receives array of professor objects
 * @param {"all"|boolean} showArchived - filter mode (default: "all" for admin)
 * @returns {function} unsubscribe function
 */
export const subscribeToProfessors = (callback, showArchived = "all") => {
  let q;

  if (showArchived === "all") {
    q = query(collection(db, PROFESSORS), orderBy("createdAt", "desc"));
  } else if (showArchived === true) {
    q = query(
      collection(db, PROFESSORS),
      where("isArchived", "==", true),
      orderBy("createdAt", "desc")
    );
  } else {
    q = query(collection(db, PROFESSORS), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snap) => {
      const active = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.isArchived !== true);
      callback(active);
    });
  }

  return onSnapshot(q, (snap) => {
    // ✅ REVISION 2: Filter out admin preview docs from professor lists
    const profs = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => !p.isAdminPreview);
    callback(profs);
  });
};

// ── Admin Preview Helpers ─────────────────────────────────────────────────────

/**
 * Temporarily registers the admin as a professor so ProtectedRoute
 * allows access to /professor. Uses email as doc ID for easy cleanup.
 * The isAdminPreview flag hides this doc from all professor lists.
 *
 * @param {Object} user - Firebase auth user object
 */
export const addAdminAsTemporaryProfessor = async (user) => {
  await setDoc(doc(db, PROFESSORS, user.email), {
    name: user.displayName || "Admin (Preview)",
    email: user.email,
    department: "System Administrator",
    isBlocked: false,
    isArchived: false,
    isAdminPreview: true,   // hides from subscribeToProfessors lists
    createdAt: new Date(),
  });
};

/**
 * Removes the temporary professor doc created by addAdminAsTemporaryProfessor.
 * Called when admin clicks "Exit Preview" or on AdminDashboard mount (cleanup).
 *
 * @param {string} email - admin's email address (used as doc ID)
 */
export const removeAdminTemporaryProfessor = async (email) => {
  await deleteDoc(doc(db, PROFESSORS, email));
};