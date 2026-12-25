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
    const raw = localStorage.getItem(QUEUE_KEY) || localStorage.getItem("voicekhata_offline_queue") || "[]";
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineEntry(entryPayload) {
  if (typeof window === "undefined") return [];
  const queue = getOfflineQueue();
  const idempotencyKey = entryPayload?.idempotencyKey || makeIdempotencyKey();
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
    return { synced: 0, failed: 0, remaining: len };
  }
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, failed: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    // Do not auto-retry permanent 4xx errors infinitely, await manual review
    if (item.status === "failed") {
      remaining.push(item);
      failed += 1;
      continue;
    }

    try {
      const idempotencyKey = item.idempotencyKey || item.payload?.idempotencyKey || makeIdempotencyKey();
      await apiClient.createEntry({ ...item.payload, idempotencyKey }, { idempotencyKey });
      synced += 1;
    } catch (err) {
      const isPermanentClientError =
        !err.isNetworkError && typeof err.status === "number" && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429;
      if (isPermanentClientError) {
        failed += 1;
        remaining.push({
          ...item,
          status: "failed",
          attempts: (item.attempts || 0) + 1,
          lastError: err.message || "Validation error, review entry",
        });
      } else {
        remaining.push({
          ...item,
          status: "pending",
          attempts: (item.attempts || 0) + 1,
          lastError: err.message || "Temporary network error",
        });
      }
    }
  }

  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  localStorage.removeItem("voicekhata_offline_queue");
  window.dispatchEvent(new Event("srutik:queue-change"));
  return { synced, failed, remaining: remaining.length };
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
