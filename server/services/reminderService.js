"use strict";

/**
 * reminderService.js
 * Builds WhatsApp reminder deep links safely (never truncates 10-digit numbers
 * starting with "91") and preserves user-selected tone even on custom messages.
 */

const Reminder = require("../models/Reminder");
const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const { buildReminderMessage, formatCurrency } = require("../i18n");
const { toWhatsAppDigits } = require("../utils/phone");
const { rupeesToPaise, paiseToRupees } = require("../utils/money");

const DUPLICATE_WINDOW_HOURS = 12;
const VALID_TONES = ["polite", "friendly", "firm", "urgent"];

const normalizeTone = (tone) => {
  const t = String(tone || "polite").toLowerCase().trim();
  return VALID_TONES.includes(t) ? t : "polite";
};

const generateMessage = (customer, entry, tone, languageOverride = null) => {
  const owner = customer.userId && typeof customer.userId === "object" ? customer.userId : null;
  const lang = languageOverride || owner?.language || "en";
  const amountPaise = entry
    ? entry.remainingPaise ?? rupeesToPaise(entry.remainingAmount ?? entry.amount)
    : customer.totalOwedPaise ?? rupeesToPaise(customer.totalOwed || 0);
  const amountRupees = paiseToRupees(amountPaise);
  const formattedAmount = formatCurrency(amountRupees, lang);
  const mappedTone = tone === "polite" ? "friendly" : tone;

  return buildReminderMessage(lang, mappedTone, {
    name: customer.name,
    amount: formattedAmount,
    shop: owner?.shopName || "Srutik Store",
    isOverdue: entry?.dueDate ? new Date(entry.dueDate) < new Date() : false,
    isPartial: entry?.status === "partial",
    dueDate: entry?.dueDate || null,
  });
};

/**
 * Generates a safe WhatsApp deep link using normalized Indian digits.
 * Correctly preserves valid 10-digit numbers starting with "91" (e.g. 9123456789).
 */
const generateWhatsAppLink = (phone, message) => {
  const encoded = encodeURIComponent(String(message || ""));
  const digits = toWhatsAppDigits(phone);
  if (digits) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
};

const getReminderType = (entry) => {
  if (!entry) return "general";
  if (entry.dueDate && new Date(entry.dueDate) < new Date()) return "overdue";
  if (entry.status === "partial") return "partial_due";
  return "payment_due";
};

const isDuplicate = async (userId, customerId, entryId) => {
  const windowStart = new Date(Date.now() - DUPLICATE_WINDOW_HOURS * 60 * 60 * 1000);
  const existing = await Reminder.findOne({
    userId,
    customerId,
    entryId,
    sentAt: { $gte: windowStart },
  });
  return Boolean(existing);
};

const sendReminder = async ({
  userId,
  customerId,
  entryId = null,
  tone = "polite",
  customMessage = null,
  language = null,
}) => {
  if (!userId) {
    const err = new Error("Authenticated merchant identity required.");
    err.statusCode = 401;
    throw err;
  }

  const chosenTone = normalizeTone(tone);

  const customer = await Customer.findOne({ _id: customerId, userId, isActive: true }).populate("userId");
  if (!customer) {
    const err = new Error("Customer not found or access denied.");
    err.statusCode = 404;
    throw err;
  }

  let entry = null;
  if (entryId) {
    entry = await Entry.findOne({
      _id: entryId,
      userId,
      customerId,
      type: "credit",
      deletedAt: null,
    });
    if (!entry) {
      const err = new Error("Credit entry not found for this customer.");
      err.statusCode = 404;
      throw err;
    }
    if (entry.status === "paid") {
      const err = new Error("Entry is already fully paid. No reminder needed.");
      err.statusCode = 400;
      throw err;
    }
  }

  if (!customMessage && entryId && (await isDuplicate(userId, customerId, entryId))) {
    const err = new Error(`A reminder was already sent within the last ${DUPLICATE_WINDOW_HOURS} hours.`);
    err.statusCode = 429;
    throw err;
  }

  const owner = customer.userId && typeof customer.userId === "object" ? customer.userId : null;
  const resolvedLang = language || owner?.language || "en";
  const finalMessage =
    customMessage && String(customMessage).trim()
      ? String(customMessage).trim().slice(0, 2000)
      : generateMessage(customer, entry, chosenTone, resolvedLang);

  const whatsappLink = generateWhatsAppLink(customer.phone, finalMessage);
  const amountPaise = entry
    ? entry.remainingPaise ?? rupeesToPaise(entry.remainingAmount ?? entry.amount)
    : customer.totalOwedPaise ?? rupeesToPaise(customer.totalOwed || 0);

  // Preserve the user's selected tone even when customMessage is provided (SRK-032).
  const reminder = await Reminder.create({
    userId,
    customerId,
    entryId: entryId || undefined,
    message: finalMessage,
    whatsappLink,
    tone: chosenTone,
    language: resolvedLang,
    channel: "WhatsApp",
    status: "sent",
    sentAt: new Date(),
    snapshot: {
      customerName: customer.name,
      customerPhone: customer.phone || null,
      amountPaise,
      amount: paiseToRupees(amountPaise),
      entryType: entry ? entry.type : "general",
      entryStatus: entry ? entry.status : "pending",
    },
  });

  return reminder;
};

module.exports = { sendReminder, generateMessage, generateWhatsAppLink, normalizeTone, getReminderType };
