"use strict";

const mongoose = require("mongoose");
const { sendReminder } = require("../services/reminderService");
const Reminder = require("../models/Reminder");
const Customer = require("../models/Customer");
const Entry = require("../models/Entry");
const asyncHandler = require("../middleware/asyncHandler");

const sendReminderHandler = asyncHandler(async (req, res) => {
  const { customerId, tone, message, entryId, language } = req.body || {};
  const userId = req.user.id;

  if (!customerId || !mongoose.Types.ObjectId.isValid(customerId)) {
    return res.status(400).json({ success: false, message: "Valid customerId is required" });
  }

  const customer = await Customer.findOne({ _id: customerId, userId, isActive: true });
  if (!customer) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }

  const customerOwedPaise =
    typeof customer.totalOwedPaise === "number"
      ? Math.round(customer.totalOwedPaise)
      : Math.round(Number(customer.totalOwed || 0) * 100);
  if (customerOwedPaise <= 0) {
    return res.status(400).json({
      success: false,
      code: "NO_PENDING_BALANCE",
      message: "Cannot send a payment reminder when the pending balance is ₹0.",
    });
  }

  let resolvedEntryId = entryId || null;
  if (!resolvedEntryId && !message) {
    const activeEntry = await Entry.findOne({
      customerId,
      userId,
      deletedAt: null,
      type: "credit",
      status: { $in: ["pending", "partial", "overdue"] },
    }).sort({ createdAt: -1 });

    if (!activeEntry) {
      return res.status(400).json({
        success: false,
        message: "No outstanding credit entries found for this customer to remind.",
      });
    }
    resolvedEntryId = activeEntry._id;
  }

  if (resolvedEntryId && !mongoose.Types.ObjectId.isValid(resolvedEntryId)) {
    return res.status(400).json({ success: false, message: "Invalid entryId" });
  }

  if (resolvedEntryId) {
    const targetEntry = await Entry.findOne({ _id: resolvedEntryId, userId, customerId, deletedAt: null }).lean();
    if (!targetEntry) {
      return res.status(404).json({ success: false, message: "Credit entry not found." });
    }
    const remPaise =
      typeof targetEntry.remainingPaise === "number"
        ? Math.round(targetEntry.remainingPaise)
        : Math.round(Number(targetEntry.remainingAmount ?? targetEntry.amount ?? 0) * 100);
    if (remPaise <= 0 || targetEntry.status === "paid") {
      return res.status(400).json({
        success: false,
        code: "ENTRY_ALREADY_PAID",
        message: "Cannot send a payment reminder for an already settled entry.",
      });
    }
  }

  const reminder = await sendReminder({
    userId,
    customerId,
    entryId: resolvedEntryId,
    tone: tone || "polite",
    customMessage: message || null,
    language: language || null,
  });

  return res.status(201).json({ success: true, data: reminder });
});

const getCustomerReminders = asyncHandler(async (req, res) => {
  const { customerId } = req.params;
  const userId = req.user.id;

  if (!mongoose.Types.ObjectId.isValid(customerId)) {
    return res.status(400).json({ success: false, message: "Invalid customerId" });
  }

  const customer = await Customer.findOne({ _id: customerId, userId });
  if (!customer) {
    return res.status(404).json({ success: false, message: "Customer not found or access denied." });
  }

  const reminders = await Reminder.find({ userId, customerId })
    .populate("entryId", "amount remainingAmount status dueDate")
    .sort({ sentAt: -1 });

  return res.status(200).json({ success: true, data: reminders });
});

const getReminders = asyncHandler(async (req, res) => {
  const { customerId, page = 1, limit = 20 } = req.query;
  const userId = req.user.id;
  const filter = { userId };

  if (customerId) {
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ success: false, message: "Invalid customerId" });
    }
    const customer = await Customer.findOne({ _id: customerId, userId });
    if (!customer) {
      return res.status(404).json({ success: false, message: "Customer not found or access denied." });
    }
    filter.customerId = customerId;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [reminders, total] = await Promise.all([
    Reminder.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("customerId", "name phone totalOwed")
      .populate("entryId", "amount type status dueDate"),
    Reminder.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: reminders,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    },
  });
});

const deleteReminder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: "Invalid reminder ID" });
  }

  const deleted = await Reminder.findOneAndDelete({ _id: id, userId });
  if (!deleted) {
    return res.status(404).json({ success: false, message: "Reminder not found or access denied." });
  }

  return res.status(200).json({ success: true, message: "Reminder deleted successfully" });
});

module.exports = {
  sendReminder: sendReminderHandler,
  sendReminderHandler,
  getCustomerReminders,
  getReminders,
  deleteReminder,
};
