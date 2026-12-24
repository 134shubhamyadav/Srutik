"use client";

import { apiClient } from "./apiClient";

const QUEUE_KEY = "voicekhata_offline_queue";

export function getOfflineQueue() {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function enqueueOfflineEntry(entryPayload) {
  if (typeof window === "undefined") return [];
  const queue = getOfflineQueue();
  const next = [
    ...queue,
    { id: `offline-${Date.now()}`, queuedAt: new Date().toISOString(), payload: entryPayload },
  ];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("voicekhata:queue-change"));
  return next;
}

export async function flushOfflineQueue() {
  if (typeof window === "undefined" || !navigator.onLine) return { synced: 0, remaining: getOfflineQueue().length };
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;

  for (const item of queue) {
    try {
      await apiClient.createEntry(item.payload);
      synced += 1;
    } catch {
      remaining.push(item);
    }
  }

  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new Event("voicekhata:queue-change"));
  return { synced, remaining: remaining.length };
}

export function downloadCsv(filename, headers, rows) {
  if (typeof window === "undefined") return;
  const escape = (val) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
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
