"use strict";

/**
 * istDate.js
 * Canonical Asia/Kolkata (IST, UTC+05:30) business date helpers.
 * Never use UTC toISOString().split("T")[0] for Indian merchant business dates.
 */

const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Formats any Date/timestamp into YYYY-MM-DD in Asia/Kolkata timezone.
 * @param {Date|string|number} [input=new Date()]
 * @returns {string} YYYY-MM-DD
 */
function toISTDateKey(input = new Date()) {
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

/**
 * Returns a YYYY-MM-DD date key offset by `days` from `baseDate` in IST.
 * @param {number} days
 * @param {Date|string|number} [baseDate=new Date()]
 * @returns {string}
 */
function addDaysIST(days, baseDate = new Date()) {
  const baseKey = toISTDateKey(baseDate);
  const [y, m, d] = baseKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Returns UTC [start, end] Date bounds covering the entire IST calendar day `dateKey`.
 * Example: 2026-05-10 IST => [2026-05-09T18:30:00.000Z, 2026-05-10T18:29:59.999Z]
 * @param {string} [dateKey]
 * @returns {{ dateKey: string, start: Date, end: Date }}
 */
function getISTDayBounds(dateKey = toISTDateKey()) {
  const match = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const key = match ? dateKey : toISTDateKey();
  const [y, m, d] = key.split("-").map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000 - 1;
  return {
    dateKey: key,
    start: new Date(startUtcMs),
    end: new Date(endUtcMs),
  };
}

/**
 * Parses an YYYY-MM-DD string as IST start-of-day Date object.
 * @param {string} dateKey
 * @returns {Date|null}
 */
function parseISTDate(dateKey) {
  if (!dateKey) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey).trim())) {
    return getISTDayBounds(String(dateKey).trim()).start;
  }
  const d = new Date(dateKey);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Returns current IST hour (0-23).
 * @param {Date|string|number} [input=new Date()]
 * @returns {number}
 */
function getISTHour(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return 12;
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(d);
  return parseInt(hourStr, 10) % 24;
}

/**
 * Formats a Date into IST YYYY-MM month key.
 */
function toISTMonthKey(input = new Date()) {
  const key = toISTDateKey(input);
  return key ? key.slice(0, 7) : null;
}

/**
 * Resolves an optional YYYY-MM-DD / ISO transactionDate into a safe IST Date.
 * Defaults to `now` when omitted, today, invalid, or in the future.
 * @param {Date|string|number|null} [transactionDateInput]
 * @returns {Date}
 */
function resolveEntryTimestamp(transactionDateInput) {
  const now = new Date();
  if (!transactionDateInput) return now;
  const raw = String(transactionDateInput).trim();
  if (!raw) return now;
  const key = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : toISTDateKey(raw);
  if (!key) return now;
  const [y, m, d] = key.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return now;
  }
  const todayKey = toISTDateKey(now);
  if (!todayKey || key >= todayKey) return now;
  return new Date(`${key}T12:00:00+05:30`);
}

module.exports = {
  IST_TIMEZONE,
  toISTDateKey,
  toISTMonthKey,
  addDaysIST,
  getISTDayBounds,
  parseISTDate,
  getISTHour,
  resolveEntryTimestamp,
};
