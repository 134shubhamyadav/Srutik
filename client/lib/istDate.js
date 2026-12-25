"use strict";

/**
 * client/lib/istDate.js
 * Canonical Asia/Kolkata (IST, UTC+05:30) business date helpers for the browser & Next.js server.
 */

export const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function toISTDateKey(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function addDaysIST(days, baseDate = new Date()) {
  const baseKey = toISTDateKey(baseDate);
  const [y, m, d] = baseKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function getISTMonthKey(input = new Date()) {
  const key = toISTDateKey(input);
  return key ? key.slice(0, 7) : null;
}

export function getISTHour(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return 12;
  const h = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(d);
  return parseInt(h, 10) % 24;
}

export function getISTDayBoundsMs(dateKey = toISTDateKey()) {
  const [y, m, d] = String(dateKey).split("-").map(Number);
  const startMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  return { startMs, endMs: startMs + 86_400_000 - 1 };
}
