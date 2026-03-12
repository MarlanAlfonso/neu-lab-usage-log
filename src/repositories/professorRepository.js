// ============================================================
// src/repositories/professorRepository.js
// DESIGN PATTERN: Repository Pattern + Observer Pattern
//
// REVISION 1 CHANGES:
//   + archiveProfessor(professorId, currentArchivedStatus)
//   ~ subscribeToProfessors() — now accepts showArchived param
// ============================================================

import {
  collection,
  doc,
  addDoc,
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
    isArchived: false,        // ✅ REVISION 1: explicit default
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

// ✅ REVISION 1: Archive instead of delete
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
 * REVISION 1 UPDATE:
 * - Default behavior (showArchived = false): returns only active professors
 *   where isArchived == false OR isArchived is undefined (legacy records)
 * - Pass showArchived = true to get archived professors
 * - Pass showArchived = "all" to get all professors (used by AdminDashboard
 *   to populate both Active and Archived tabs with a single subscription)
 *
 * @param {function} callback - receives array of professor objects
 * @param {"all"|boolean} showArchived - filter mode (default: "all" for admin)
 * @returns {function} unsubscribe function — call on component unmount!
 *
 * @example — Admin Dashboard (both tabs, one subscription):
 * useEffect(() => {
 *   const unsub = subscribeToProfessors((data) => setProfessors(data));
 *   return () => unsub();
 * }, []);
 *
 * @example — Active professors only:
 * const unsub = subscribeToProfessors(callback, false);
 *
 * @example — Archived professors only:
 * const unsub = subscribeToProfessors(callback, true);
 */
export const subscribeToProfessors = (callback, showArchived = "all") => {
  let q;

  if (showArchived === "all") {
    // Fetch all — UI filters into tabs
    q = query(collection(db, PROFESSORS), orderBy("createdAt", "desc"));
  } else if (showArchived === true) {
    // Archived only
    q = query(
      collection(db, PROFESSORS),
      where("isArchived", "==", true),
      orderBy("createdAt", "desc")
    );
  } else {
    // Active only (isArchived == false OR field missing on legacy records)
    // Firestore doesn't support OR across missing fields natively,
    // so we fetch all and filter client-side for legacy safety.
    q = query(collection(db, PROFESSORS), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snap) => {
      const active = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.isArchived !== true);
      callback(active);
    });
  }

  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};