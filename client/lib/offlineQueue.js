"use client";

import { apiClient } from "./apiClient";

const QUEUE_KEY = "srutik_offline_queue";

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `srk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOfflineQueue() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY) || "[]";
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let isFlushing = false;

export function enqueueOfflineEntry(entryPayload) {
  if (typeof window === "undefined") return [];
  const queue = getOfflineQueue();
  const idempotencyKey = entryPayload?.idempotencyKey || makeIdempotencyKey();
  if (queue.some((existing) => existing.idempotencyKey === idempotencyKey || existing.id === idempotencyKey)) {
    return queue;
  }
  const item = {
    id: idempotencyKey,
    idempotencyKey,
    status: "pending",
    queuedAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
    payload: { ...entryPayload, idempotencyKey },
  };
  const next = [...queue, item];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("srutik:queue-change"));
  return next;
}

export function removeOfflineEntry(id) {
  if (typeof window === "undefined") return [];
  const next = getOfflineQueue().filter((item) => item.id !== id);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("srutik:queue-change"));
  return next;
}

export async function flushOfflineQueue() {
  if (typeof window === "undefined" || !navigator.onLine) {
    const len = getOfflineQueue().length;
    return { synced: 0, failed: 0, remaining: len, authExpired: false };
  }
  if (isFlushing) {
    const len = getOfflineQueue().length;
    return { synced: 0, failed: 0, remaining: len, authExpired: false, skipped: true };
  }
  const snapshot = getOfflineQueue();
  if (snapshot.length === 0) return { synced: 0, failed: 0, remaining: 0, authExpired: false };

  isFlushing = true;
  const syncedIds = new Set();
  const updatedById = new Map();
  let synced = 0;
  let failed = 0;
  let authExpired = false;

  try {
    for (const item of snapshot) {
      // Do not auto-retry permanent 4xx validation errors infinitely; await manual review
      if (item.status === "failed") {
        failed += 1;
        continue;
      }

      if (authExpired) {
        continue;
      }

      try {
        const idempotencyKey = item.idempotencyKey || item.payload?.idempotencyKey || makeIdempotencyKey();
        await apiClient.createEntry({ ...item.payload, idempotencyKey }, { idempotencyKey });
        synced += 1;
        syncedIds.add(item.id);
      } catch (err) {
        const status = typeof err?.status === "number" ? err.status : 0;
        // Session expiry / auth errors must keep entries safely queued until user logs back in
        if (!err?.isNetworkError && (status === 401 || status === 403)) {
          authExpired = true;
          updatedById.set(item.id, {
            ...item,
            status: "pending",
            attempts: (item.attempts || 0) + 1,
            lastError: "Sign in again to sync this queued entry.",
          });
          continue;
        }

        const isPermanentClientError =
          !err?.isNetworkError && status >= 400 && status < 500 && status !== 408 && status !== 429;
        if (isPermanentClientError) {
          failed += 1;
          updatedById.set(item.id, {
            ...item,
            status: "failed",
            attempts: (item.attempts || 0) + 1,
            lastError: err.message || "Validation error, review entry",
          });
        } else {
          updatedById.set(item.id, {
            ...item,
            status: "pending",
            attempts: (item.attempts || 0) + 1,
            lastError: err.message || "Temporary network error",
          });
        }
      }
    }

    // Merge against the latest queue so entries added while syncing are never lost
    const latest = getOfflineQueue();
    const merged = latest
      .filter((item) => !syncedIds.has(item.id))
      .map((item) => (updatedById.has(item.id) ? updatedById.get(item.id) : item));

    localStorage.setItem(QUEUE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event("srutik:queue-change"));
    return { synced, failed, remaining: merged.length, authExpired };
  } finally {
    isFlushing = false;
  }
}

/**
 * Neutralizes CSV/Excel formula injection (=, +, -, @, tab, CR) (SRK-030).
 */
export function sanitizeCsvCell(val) {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function downloadCsv(filename, headers, rows) {
  if (typeof window === "undefined") return;
  const csv = [
    headers.map(sanitizeCsvCell).join(","),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
