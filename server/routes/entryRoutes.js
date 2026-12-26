"use strict";

const express = require("express");
const router = express.Router();
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");
const {
  createEntry,
  createEntriesBatch,
  getEntries,
  getTrashEntries,
  getEntryById,
  updateEntry,
  updateEntryStatus,
  makePayment,
  getReceipt,
  fetchPaymentHistory,
  getCustomerEntries,
  deleteEntry,
  restoreEntry,
  deleteEntryPermanent,
} = require("../controllers/entryController");

router.use(authMiddleware);

router.get("/trash", requireRole("owner"), getTrashEntries);
router.post("/batch", createEntriesBatch);
router.get("/customer/:customerId", getCustomerEntries);

router.post("/", createEntry);
router.get("/", getEntries);
router.get("/:id", getEntryById);
router.patch("/:id", updateEntry);
router.patch("/:id/status", updateEntryStatus);
router.post("/:id/pay", makePayment);
router.get("/:id/receipt", getReceipt);
router.get("/:id/payments", fetchPaymentHistory);
router.post("/:id/restore", requireRole("owner"), restoreEntry);
router.delete("/:id/permanent", deleteEntryPermanent);
router.delete("/:id", deleteEntry);

module.exports = router;
