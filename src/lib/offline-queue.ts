"use client";

export type OfflineMutation =
  | { type: "move-card"; payload: { cardId: string; listId: string; position: string } }
  | { type: "move-list"; payload: { listId: string; position: string } }
  | {
      type: "create-card";
      payload: { listId: string; title: string; clientId: string };
    }
  | {
      type: "add-comment";
      payload: { cardId: string; body: string; clientId: string };
    };

type QueueRecord = OfflineMutation & {
  id: string;
  userId: string;
  createdAt: number;
};

const DB_NAME = "orbitask-offline";
const DB_VERSION = 1;
const STORE = "mutations";
const EVENT = "orbitask:offline-queue";

let dbPromise: Promise<IDBDatabase> | null = null;
let flushing: Promise<{ synced: number; failed: number }> | null = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

function dispatchChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVENT));
}

async function recordsForUser(userId: string) {
  const db = await openDb();
  return new Promise<QueueRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const index = tx.objectStore(STORE).index("userId");
    const request = index.getAll(userId);
    request.onsuccess = () =>
      resolve(
        (request.result as QueueRecord[]).sort(
          (a, b) => a.createdAt - b.createdAt,
        ),
      );
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueOfflineMutation(
  userId: string,
  mutation: OfflineMutation,
) {
  const record: QueueRecord = {
    ...mutation,
    id: crypto.randomUUID(),
    userId,
    createdAt: Date.now(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).add(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  dispatchChange();
}

export async function getOfflineQueueCount(userId: string) {
  if (typeof indexedDB === "undefined") return 0;
  try {
    return (await recordsForUser(userId)).length;
  } catch {
    return 0;
  }
}

async function removeRecord(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOfflineQueue(userId: string) {
  const db = await openDb();
  const records = await recordsForUser(userId);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const record of records) store.delete(record.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  dispatchChange();
}

export function flushOfflineQueue(userId: string) {
  if (flushing) return flushing;
  flushing = (async () => {
    const records = await recordsForUser(userId);
    let synced = 0;
    let failed = 0;

    for (const record of records) {
      try {
        const response = await fetch("/api/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Orbitask-Sync": "1",
          },
          body: JSON.stringify({
            type: record.type,
            payload: record.payload,
          }),
        });

        if (response.status === 401 || response.status === 429) break;
        if (!response.ok) {
          failed += 1;
          break;
        }

        const result = (await response.json()) as { ok?: boolean };
        if (result.ok) {
          await removeRecord(record.id);
          synced += 1;
        } else {
          await removeRecord(record.id);
          failed += 1;
        }
      } catch {
        break;
      }
    }

    dispatchChange();
    return { synced, failed };
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export { EVENT as OFFLINE_QUEUE_EVENT };
