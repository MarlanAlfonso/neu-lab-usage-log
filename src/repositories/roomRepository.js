// ============================================================
// src/repositories/roomRepository.js
// DESIGN PATTERN: Repository Pattern + Observer Pattern
//
// REVISION 2 CHANGES:
//   + forceTimeOutRoom(roomId) — clears occupancy fields
// ============================================================

import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  getDocs,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

const ROOMS = "rooms";

export const FALLBACK_ROOMS = [
  "M101", "M102", "M103", "M104",
  "M105", "M106", "M107", "M108",
];

/**
 * Adds a new room to the system.
 * @param {Object} data - { name, description, floor }
 * @returns {Promise<DocumentReference>}
 */
export const addRoom = async ({ name, description, floor }) => {
  return await addDoc(collection(db, ROOMS), {
    name: name.trim().toUpperCase(),
    description: description.trim(),
    floor: floor.trim(),
    isActive: true,
    isOccupied: false,
    currentSessionId: null,
    createdAt: serverTimestamp(),
  });
};

/**
 * Checks if a room with the given name already exists.
 * @param {string} name
 * @returns {Promise<boolean>}
 */
export const roomExists = async (name) => {
  const q = query(
    collection(db, ROOMS),
    where("name", "==", name.trim().toUpperCase())
  );
  const snap = await getDocs(q);
  return !snap.empty;
};

/**
 * Gets all active room names as a plain string array.
 * Returns FALLBACK_ROOMS if no rooms exist in Firestore yet.
 * @returns {Promise<string[]>}
 */
export const getActiveRoomNames = async () => {
  const q = query(
    collection(db, ROOMS),
    where("isActive", "==", true),
    orderBy("createdAt", "asc")
  );
  const snap = await getDocs(q);
  if (snap.empty) return FALLBACK_ROOMS;
  return snap.docs.map((d) => d.data().name);
};

/**
 * Toggles a room's active/inactive status.
 * @param {string} roomId
 * @param {boolean} currentActiveStatus
 */
export const toggleRoomStatus = async (roomId, currentActiveStatus) => {
  await updateDoc(doc(db, ROOMS, roomId), {
    isActive: !currentActiveStatus,
  });
};

/**
 * Permanently removes a room from the system.
 * Existing session logs are NOT affected.
 * @param {string} roomId
 */
export const deleteRoom = async (roomId) => {
  await deleteDoc(doc(db, ROOMS, roomId));
};

// ✅ REVISION 2: Force time out support
/**
 * Clears occupancy state on a room after an admin forces a time out.
 * Call this AFTER calling endSession() from sessionRepository.
 *
 * @param {string} roomId - Firestore document ID
 *
 * @example — used with sessionRepository.endSession():
 * await endSession(sessionId, durationSeconds);
 * await forceTimeOutRoom(roomId);
 */
export const forceTimeOutRoom = async (roomId) => {
  await updateDoc(doc(db, ROOMS, roomId), {
    isOccupied: false,
    currentSessionId: null,
  });
};

/**
 * Subscribes to ALL rooms in real-time (admin view).
 * @param {function} callback - receives array of full room objects
 * @returns {function} unsubscribe function
 */
export const subscribeToRooms = (callback) => {
  const q = query(
    collection(db, ROOMS),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
};

/**
 * Subscribes to ACTIVE rooms only, returns names as string array.
 * Falls back to FALLBACK_ROOMS if Firestore returns empty.
 * @param {function} callback - receives string[] of active room names
 * @returns {function} unsubscribe function
 */
export const subscribeToActiveRoomNames = (callback) => {
  const q = query(
    collection(db, ROOMS),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const active = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.isActive !== false)
        .map((r) => r.name);
      callback(active.length > 0 ? active : FALLBACK_ROOMS);
    },
    () => callback(FALLBACK_ROOMS)
  );
};