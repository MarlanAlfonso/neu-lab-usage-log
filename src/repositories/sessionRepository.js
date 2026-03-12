// DESIGN PATTERN: Repository Pattern + Observer Pattern

import {
  collection,
  doc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

const SESSIONS = "sessions";
/**
 * Creates a new active session when a professor times in.
 * @param {string} professorEmail
 * @param {string} professorName
 * @param {string} roomName
 * @returns {Promise<DocumentReference>} the new session doc ref
 */

export const createSession = async (professorEmail, professorName, roomName) => {
  return await addDoc(collection(db, SESSIONS), {
    professorEmail,
    professorName,
    roomName,
    timeIn: serverTimestamp(),
    timeOut: null,
    status: "active",
    duration: null,
  });
};

/**
 * Checks if a professor already has an active session.
 * @param {string} professorEmail
 * @returns {Promise<boolean>} true if active session exists
 */

export const checkActiveSession = async (professorEmail) => {
  const q = query(
    collection(db, SESSIONS),
    where("professorEmail", "==", professorEmail),
    where("status", "==", "active")
  );
  const snap = await getDocs(q);
  return !snap.empty;
};

/**
 * Ends an active session when a professor times out.
 * @param {string} sessionId
 * @param {number} durationSeconds - total elapsed time in seconds
 */

export const endSession = async (sessionId, durationSeconds) => {
  await updateDoc(doc(db, SESSIONS, sessionId), {
    timeOut: serverTimestamp(),
    status: "completed",
    duration: durationSeconds,
  });
};

/**
 * Subscribes to a specific session document in real-time.
 * @param {string} sessionId
 * @param {function} callback - receives session data object or null
 * @returns {function} unsubscribe function
 */

export const subscribeToSession = (sessionId, callback) => {
  return onSnapshot(doc(db, SESSIONS, sessionId), (snap) => {
    if (snap.exists()) {
      callback({ id: snap.id, ...snap.data() });
    } else {
      callback(null);
    }
  });
};

/**
 * Subscribes to the active session of a specific professor.
 * @param {string} professorEmail
 * @param {function} callback - receives session object or null
 * @returns {function} unsubscribe function
 */

export const subscribeToActiveProfessorSession = (professorEmail, callback) => {
  const q = query(
    collection(db, SESSIONS),
    where("professorEmail", "==", professorEmail),
    where("status", "==", "active")
  );
  return onSnapshot(q, (snap) => {
    if (!snap.empty) {
      const d = snap.docs[0];
      callback({ id: d.id, ...d.data() });
    } else {
      callback(null);
    }
  });
};

/**
 * Subscribes to the recent session history of a professor.
 * @param {string} professorEmail
 * @param {function} callback - receives array of session objects
 * @param {number} maxResults - how many sessions to fetch (default 10)
 * @returns {function} unsubscribe function
 */

export const subscribeToProfessorSessions = (professorEmail, callback, maxResults = 10) => {
  const q = query(
    collection(db, SESSIONS),
    where("professorEmail", "==", professorEmail),
    orderBy("timeIn", "desc"),
    limit(maxResults)
  );
  return onSnapshot(q, (snap) => {
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(all);
  });
};

/**
 * Subscribes to ALL sessions (admin view).
 * @param {function} callback - receives array of all session objects
 * @returns {function} unsubscribe function
 */
export const subscribeToAllSessions = (callback) => {
  const q = query(
    collection(db, SESSIONS),
    orderBy("timeIn", "desc")
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};