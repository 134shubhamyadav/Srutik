"use client";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Mic, Bell, Phone, MessageCircle, TrendingUp, TrendingDown, Clock, CheckCircle, AlertCircle, IndianRupee, QrCode, Copy, X, Star, FileText, Pencil, Trash2, History, CalendarClock, RotateCcw, ShieldCheck, Share2, Split, Sparkles, Image as ImageIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Avatar, RiskBadge, Card, Button } from "@/components/ui";
import StatementModal from "@/components/customers/StatementModal";
import { apiClient } from "@/lib/apiClient";
import { useAuth } from "@/context/AuthContext";
import { scoreCustomerCreditRiskML } from "@/lib/mlEngine";
import { getMultilingualReminder, normalizeLangCode } from "@/lib/languages";
import { normalizeIndianPhone10 } from "@/lib/phone";
import { useT } from "@/lib/i18n";

function RiskMeter({ level, label }) {
  const { t } = useT();
  const pct = level === "high" ? 80 : level === "medium" ? 50 : 20;
  const color = level === "high" ? "from-rose-400 to-rose-600" : level === "medium" ? "from-amber-400 to-amber-500" : "from-emerald-400 to-emerald-500";
  return (
    <div>
      <div className="flex justify-between items-center mb-2.5">
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tracking-normal">{label || t("custPaymentHabit", "Payment Habit")}</span>
        <RiskBadge level={level} />
      </div>
      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ delay: 0.3, duration: 0.8 }}
          className={`h-full bg-gradient-to-r ${color} rounded-full`} />
      </div>
      <div className="flex justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 mt-1.5">
        <span>{t("riskRegular", "Regular")}</span><span>{t("riskWatch", "Watch")}</span><span>{t("riskFollowUp", "Follow up")}</span>
      </div>
    </div>
  );
}

function TxRow({ tx, onReceipt, onEdit, onDelete }) {
  const { t } = useT();
  const [showHistory, setShowHistory] = useState(false);
  const isCredit = tx.type === "credit";
  const statusIcons = { pending: Clock, paid: CheckCircle, overdue: AlertCircle, disputed: AlertCircle };
  const StatusIcon = statusIcons[tx.status] || Clock;
  const statusLabel = tx.status === "paid" ? t("txPaid", "paid") : tx.status === "overdue" ? t("txOverdue", "overdue") : tx.status === "pending" ? t("txPending", "pending") : tx.status;
  const hasHistory = Array.isArray(tx.history) && tx.history.length > 0;
  const formattedDue =
    isCredit && tx.status !== "paid" && tx.dueDate
      ? new Date(tx.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
      : null;
  return (
    <div className="py-3.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <div className="flex items-start gap-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 mt-0.5 ${
          isCredit
            ? "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400"
            : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400"
        }`}>
          {isCredit ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-1.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-2 break-words">{tx.note}</p>
            {tx.paymentMode && tx.type === "payment" && (
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#1579E6] border border-blue-200 dark:border-blue-900/40">
                {tx.paymentMode}
              </span>
            )}
            {formattedDue && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800/60 whitespace-nowrap">
                {t("dueShort", "Due")} {formattedDue}
              </span>
            )}
            {tx.proofUrl && (
              <a
                href={tx.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400"
              >
                <ImageIcon size={9} /> {t("billPhotoBtn", "Bill Photo")}
              </a>
            )}
          </div>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
            {tx.date}{tx.recordedBy ? ` · ${t("byActor", "by")} ${tx.recordedBy}` : ""}
          </p>
          <div className="flex items-center flex-wrap gap-3 mt-2">
            <button
              type="button"
              onClick={() => onReceipt?.(tx)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-[#1579E6] cursor-pointer"
            >
              <FileText size={11} /> {t("stmtReceiptTitle", "Receipt")}
            </button>
            <button
              type="button"
              onClick={() => onEdit?.(tx)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-[#1579E6] cursor-pointer"
            >
              <Pencil size={11} /> {t("edit", "Edit")}
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(tx)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-rose-500 cursor-pointer"
            >
              <Trash2 size={11} /> {t("delete", "Delete")}
            </button>
            {hasHistory && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-700 cursor-pointer"
              >
                <History size={11} /> {t("editedTag", "Edited")} ({tx.history.length})
              </button>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className={`text-xs font-bold tabular-nums ${isCredit ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
            {isCredit ? "-" : "+"}₹{Number(tx.amount).toLocaleString("en-IN")}
          </p>
          <div className="flex items-center justify-end gap-1 mt-0.5">
            <StatusIcon size={9} className={tx.status === "paid" ? "text-emerald-500" : tx.status === "overdue" ? "text-rose-500" : "text-amber-600"} />
            <span className={`text-[9px] font-bold uppercase tracking-wide ${tx.status === "paid" ? "text-emerald-700 dark:text-emerald-400" : tx.status === "overdue" ? "text-rose-700 dark:text-rose-400" : "text-amber-900 dark:text-amber-300"}`}>
              {statusLabel}
            </span>
          </div>
        </div>
      </div>

      {showHistory && hasHistory && (
        <div className="mt-2.5 ml-11 p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
          {tx.history.map((h, idx) => (
            <div key={idx} className="text-[10px] text-slate-600">
              <span className="font-bold text-slate-800">
                {new Date(h.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>{" "}
              (
              <span className="font-semibold">
                ₹{Number(h.before?.amount || 0).toLocaleString("en-IN")} ({h.before?.note || h.before?.type})
              </span>{" "}
              →{" "}
              <span className="font-semibold">
                ₹{Number(h.after?.amount || 0).toLocaleString("en-IN")} ({h.after?.note || h.after?.type})
              </span>)
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomerDetail() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useT();
  const { id } = useParams();
  const router = useRouter();

  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const loadSeqRef = useRef(0);

  // Edit customer details drawer states
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Reminder review drawer states
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [reminderTone, setReminderTone] = useState("friendly");
  const [reminderMsg, setReminderMsg] = useState("");
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Statement & receipt modal
  const [statementOpen, setStatementOpen] = useState(false);
  const [statementMode, setStatementMode] = useState("statement");
  const [receiptEntry, setReceiptEntry] = useState(null);

  // Promise-to-pay editor
  const [promiseDate, setPromiseDate] = useState("");
  const [promiseNote, setPromiseNote] = useState("");
  const [savingPromise, setSavingPromise] = useState(false);
  const [promiseSaved, setPromiseSaved] = useState(false);

  // Edit entry modal
  const [editingEntry, setEditingEntry] = useState(null);
  const [editEntryAmount, setEditEntryAmount] = useState("");
  const [editEntryType, setEditEntryType] = useState("credit");
  const [editEntryMode, setEditEntryMode] = useState("cash");
  const [editEntryNote, setEditEntryNote] = useState("");
  const [editEntryStatus, setEditEntryStatus] = useState("pending");
  const [savingEntryEdit, setSavingEntryEdit] = useState(false);

  // Undo soft delete toast
  const [deletedTx, setDeletedTx] = useState(null);

  // Credit limit, Passbook, ML & EMI Installments states
  const [creditLimitInput, setCreditLimitInput] = useState("10000");
  const [savingLimit, setSavingLimit] = useState(false);
  const [passbookCopied, setPassbookCopied] = useState(false);
  const [installments, setInstallments] = useState([]);
  const [emiOpen, setEmiOpen] = useState(false);
  const [emiParts, setEmiParts] = useState(3);
  const [emiFreqDays, setEmiFreqDays] = useState(7);
  const [emiAmount, setEmiAmount] = useState("");
  const [creatingEmi, setCreatingEmi] = useState(false);
  const [mlProfile, setMlProfile] = useState(null);

  const generatePresetMessage = (customerName, amount, tone) => {
    const shopName = user?.shopName || "Srutik Store";
    const userLang = normalizeLangCode(user?.language || "en");
    const mappedTone = tone === "friendly" ? "polite" : tone === "urgent" ? "firm" : "reminder";
    return getMultilingualReminder(userLang, customerName, amount, shopName, mappedTone);
  };

  // Record Cash Payment / Give Credit drawer states
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [entryType, setEntryType] = useState("payment"); // 'payment' | 'credit'
  const [paymentMode, setPaymentMode] = useState("cash"); // 'cash' | 'upi' | 'bank'
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  // UPI Callback Auto-Update Simulation state
  const [simulatingUPI, setSimulatingUPI] = useState(false);

  const handleSaveEdit = async () => {
    if (!editName.trim()) {
      setEditError(t("nameRequiredErr", "Customer name is required."));
      return;
    }
    
    const cleanPhone = editPhone.replace(/\D/g, "").slice(0, 10);
    if (cleanPhone && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setEditError(t("phoneMustBe10", "Please enter a valid 10-digit mobile number."));
      return;
    }

    setSavingEdit(true);
    setEditError("");

    try {
      const response = await apiClient.updateCustomer(id, { name: editName.trim(), phone: cleanPhone || null });
      if (response.success && response.data) {
        const updated = response.data;
        const initials = String(updated.name || "C").trim().split(/\s+/).filter(Boolean).map(n => n[0]).join("").toUpperCase().substring(0, 2) || "C";
        
        setCustomer(prev => ({
          ...prev,
          name: updated.name,
          phone: updated.phone || 'No phone number',
          avatar: initials
        }));
        
        setIsEditing(false);
      } else {
        throw new Error(response.message || "Failed to update customer details");
      }
    } catch (err) {
      console.error("Could not update customer on backend:", err);
      setEditError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSavePayment = async () => {
    const amountNum = parseFloat(paymentAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setPaymentError("Please enter a valid amount");
      return;
    }

    setSavingPayment(true);
    setPaymentError("");

    const idemKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `srk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    try {
      const isPayment = entryType === 'payment';
      const payload = {
        customerId: id,
        amount: amountNum,
        type: entryType,
        paymentMode: isPayment ? paymentMode : null,
        paymentMethod: isPayment ? paymentMode : "cash",
        note: paymentNotes.trim() || (isPayment ? `${paymentMode.toUpperCase()} payment received` : `Credit given`),
        idempotencyKey: idemKey,
      };

      const response = await apiClient.createEntry(payload, { idempotencyKey: idemKey });
      if (response.success) {
        if (response.data?.customer) {
          setCustomer((prev) =>
            prev
              ? {
                  ...prev,
                  pending: Number(response.data.customer.totalOwed ?? prev.pending),
                  advanceBalance: Number(response.data.customer.advanceBalance ?? prev.advanceBalance ?? 0),
                }
              : prev
          );
        }
        await loadCustomerDetails();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
        localStorage.setItem('recent_transaction', JSON.stringify({
          customer: customer.name,
          amount: amountNum,
          type: entryType,
          dueDate: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
          note: payload.note,
          raw: isPayment ? `Paid ₹${amountNum} via ${paymentMode.toUpperCase()}` : `Credit of ₹${amountNum} given`
        }));
        
        setIsRecordingPayment(false);
        router.push("/success");
      } else {
        throw new Error(response.message || "Failed to record entry");
      }
    } catch (err) {
      console.error("Could not save entry to backend:", err);
      setPaymentError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSimulateUPI = () => {
    setSimulatingUPI(true);
    setPaymentError("");

    setTimeout(async () => {
      try {
        const amountNum = 500;
        const payload = {
          customerId: id,
          amount: amountNum,
          type: "payment",
          paymentMode: "upi",
          paymentMethod: "upi",
          note: "Payment received via UPI",
        };

        const response = await apiClient.createEntry(payload);
        if (response.success) {
          await loadCustomerDetails();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
          }
          localStorage.setItem("recent_transaction", JSON.stringify({
            customer: customer.name,
            amount: amountNum,
            type: "payment",
            dueDate: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
            note: payload.note,
            raw: "Paytm UPI payment of ₹500",
          }));
          router.push("/success");
        } else {
          throw new Error(response.message || "UPI payment failed");
        }
      } catch (err) {
        setPaymentError(err?.message || "Could not record UPI payment. Please try again.");
      } finally {
        setSimulatingUPI(false);
      }
    }, 2000);
  };

  const handleWhatsAppReminder = () => {
    if (!customer || Number(customer.pending || 0) <= 0) return;
    setReminderTone("friendly");
    const initialMsg = generatePresetMessage(customer.name, customer.pending || 0, "friendly");
    setReminderMsg(initialMsg);
    setIsReminderOpen(true);
  };

  const handleToneChange = (tone) => {
    setReminderTone(tone);
    const updatedMsg = generatePresetMessage(customer.name, customer.pending || 0, tone);
    setReminderMsg(updatedMsg);
  };

  const handleSendReminder = async () => {
    try {
      const pendingCredit = customer.transactions && customer.transactions.find(
        tx => tx.type === 'credit' && tx.status !== 'paid'
      );
      const entryId = pendingCredit ? pendingCredit.id : undefined;
      const response = await apiClient.sendReminder(id, entryId, reminderTone, reminderMsg);
      
      if (response.success && response.data && response.data.whatsappLink) {
        window.open(response.data.whatsappLink, '_blank');
      } else {
        const cleanPhone = customer.phone.replace(/\D/g, '');
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(reminderMsg)}`, '_blank');
      }
    } catch (err) {
      console.warn("Could not save live reminder to DB, opening native WhatsApp directly.", err);
      const cleanPhone = customer.phone.replace(/\D/g, '');
      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(reminderMsg)}`, '_blank');
    } finally {
      setIsReminderOpen(false);
      loadCustomerDetails();
    }
  };

  const loadCustomerDetails = async () => {
    const seq = ++loadSeqRef.current;
    try {
      const custRes = await apiClient.getCustomerById(id);
      if (seq !== loadSeqRef.current) return;
      if (custRes.success && custRes.data) {
        const c = custRes.data;
        const initials = String(c.name || "C").trim().split(/\s+/).filter(Boolean).map(n => n[0]).join("").toUpperCase().substring(0, 2) || "C";
        
        const entriesRes = await apiClient.getEntries({ customerId: id });
        if (seq !== loadSeqRef.current) return;
        const instRes = await apiClient.getInstallments(id).catch(() => null);
        if (seq !== loadSeqRef.current) return;
        if (instRes?.success && Array.isArray(instRes.data?.items)) {
          setInstallments(instRes.data.items);
        }
        let txs = [];
        const entriesList = entriesRes.data && (entriesRes.data.items || entriesRes.data.entries || entriesRes.data);

        if (entriesRes.success && Array.isArray(entriesList)) {
          txs = entriesList.map(e => {
            return {
              id: e._id,
              type: e.type,
              amount: e.amount,
              remainingAmount: e.remainingAmount,
              paymentMode: e.paymentMethod || e.paymentMode || null,
              proofUrl: e.proofUrl || null,
              recordedBy: e.recordedBy || null,
              createdAt: e.createdAt,
              dueDate: e.dueDate || null,
              date: new Date(e.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
              note: e.note || (e.type === 'credit' ? 'Grocery items' : 'Payment received'),
              status: e.status,
              history: Array.isArray(e.history) ? e.history : [],
            };
          });
          setMlProfile(scoreCustomerCreditRiskML(c, entriesList));
        }

        // Load active reminders history from server to show in reminders timeline
        let remindersList = [];
        try {
          const remindersRes = await apiClient.getCustomerReminders(id);
          if (seq !== loadSeqRef.current) return;
          if (remindersRes.success && Array.isArray(remindersRes.data)) {
            remindersList = remindersRes.data.map(r => ({
              id: r._id,
              sentAt: new Date(r.sentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ", " + new Date(r.sentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
              status: r.status,
              message: r.message
            }));
          }
        } catch {
          console.warn("Could not fetch reminders history");
        }

        // True accounting totals across all active ledger entries (includes standalone & advance payments)
        const pendingBal = Number(c.totalOwed || 0);
        const advanceBal = Number(c.advanceBalance || 0);
        const totalCreditBal = txs
          .filter((tx) => tx.type === "credit")
          .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
        const paidBal = txs
          .filter((tx) => tx.type === "payment")
          .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

        setCustomer({
          id: c._id,
          name: c.name,
          phone: c.phone || 'No phone number',
          avatar: initials,
          color: "from-[#4285F4] to-indigo-650",
          pending: pendingBal,
          advanceBalance: advanceBal,
          totalPaid: paidBal,
          totalCredit: totalCreditBal,
          creditLimit: Number(c.creditLimit || 10000),
          passbookToken: c.passbookToken || `pb-${c._id}`,
          risk: c.riskScore || 'low',
          daysOverdue: Number(c.daysOverdue || 0),
          pinned: Boolean(c.pinned),
          promiseDate: c.promiseDate || "",
          promiseNote: c.promiseNote || "",
          transactions: txs,
          reminders: remindersList
        });
        setCreditLimitInput(String(c.creditLimit || 10000));
        setEmiAmount(String(pendingBal > 0 ? pendingBal : 2000));
        setPromiseDate(c.promiseDate || "");
        setPromiseNote(c.promiseNote || "");
      }
    } catch {
      console.warn("Could not fetch customer details from API.");
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  };

  const handleTogglePin = async () => {
    if (!customer) return;
    const nextPinned = !customer.pinned;
    setCustomer((prev) => ({ ...prev, pinned: nextPinned }));
    try {
      await apiClient.updateCustomer(id, { pinned: nextPinned });
    } catch {
      setCustomer((prev) => ({ ...prev, pinned: !nextPinned }));
    }
  };

  const handleSavePromise = async (clear = false) => {
    setSavingPromise(true);
    setPromiseSaved(false);
    const nextDate = clear ? null : (promiseDate || null);
    const nextNote = clear ? "" : promiseNote.trim();
    try {
      const res = await apiClient.updateCustomer(id, { promiseDate: nextDate, promiseNote: nextNote });
      if (res?.success) {
        setCustomer((prev) => ({ ...prev, promiseDate: nextDate || "", promiseNote: nextNote }));
        if (clear) {
          setPromiseDate("");
          setPromiseNote("");
        }
        setPromiseSaved(true);
        setTimeout(() => setPromiseSaved(false), 2000);
      }
    } finally {
      setSavingPromise(false);
    }
  };

  const openEditEntry = (tx) => {
    setEditingEntry(tx);
    setEditEntryAmount(String(tx.amount || ""));
    setEditEntryType(tx.type || "credit");
    setEditEntryMode(tx.paymentMode || "cash");
    setEditEntryNote(tx.note || "");
    setEditEntryStatus(tx.status || (tx.type === "payment" ? "paid" : "pending"));
  };

  const handleSaveEntryEdit = async () => {
    if (!editingEntry) return;
    const amt = parseFloat(editEntryAmount);
    if (Number.isNaN(amt) || amt <= 0) return;
    setSavingEntryEdit(true);
    try {
      const res = await apiClient.updateEntry(editingEntry.id, {
        amount: amt,
        type: editEntryType,
        paymentMode: editEntryType === "credit" ? null : editEntryMode,
        paymentMethod: editEntryType === "credit" ? "cash" : editEntryMode,
        note: editEntryNote.trim(),
        status: editEntryStatus,
      });
      if (res?.success) {
        setEditingEntry(null);
        await loadCustomerDetails();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
      }
    } finally {
      setSavingEntryEdit(false);
    }
  };

  const handleDeleteEntry = async (tx) => {
    try {
      const res = await apiClient.deleteEntry(tx.id);
      if (res?.success) {
        setDeletedTx(tx);
        await loadCustomerDetails();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
      }
    } catch {
      // ignore
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedTx) return;
    try {
      await apiClient.restoreEntry(deletedTx.id);
      setDeletedTx(null);
      await loadCustomerDetails();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (authLoading || !user) return;
    loadCustomerDetails();
    const onRefresh = () => loadCustomerDetails();
    window.addEventListener("srutik:ledger-updated", onRefresh);
    return () => window.removeEventListener("srutik:ledger-updated", onRefresh);
  }, [id, authLoading, user?.id, user?._id]);

  if (!customer) {
    return (
      <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] pb-28 relative">
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 pt-12 pb-7">
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => router.back()} className="w-9 h-9 bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center cursor-pointer">
              <ArrowLeft size={15} className="text-slate-500" />
            </button>
          </div>
          <div className="flex items-center gap-3.5 animate-pulse">
            <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="w-32 h-4 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="w-24 h-3 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
          </div>
        </div>
        <div className="px-5 pt-5 space-y-4 animate-pulse">
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800" />)}
          </div>
          <div className="h-20 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800" />
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-800" />)}
          </div>
        </div>
      </div>
    );
  }

  const handleSaveCreditLimit = async () => {
    const val = Number(creditLimitInput);
    if (!Number.isFinite(val) || val < 500) return;
    setSavingLimit(true);
    try {
      const res = await apiClient.updateCustomer(id, { creditLimit: val });
      if (res?.success) {
        setCustomer((prev) => ({ ...prev, creditLimit: val }));
      }
    } finally {
      setSavingLimit(false);
    }
  };

  const handleCopyPassbook = async () => {
    if (!customer?.passbookToken) return;
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/passbook/${customer.passbookToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setPassbookCopied(true);
      setTimeout(() => setPassbookCopied(false), 2000);
    } catch {
      router.push(`/passbook/${customer.passbookToken}`);
    }
  };

  const handleCreateEmiPlan = async (e) => {
    e.preventDefault();
    const totalAmount = Number(emiAmount);
    if (!totalAmount || totalAmount <= 0) return;
    setCreatingEmi(true);
    try {
      const res = await apiClient.createInstallmentPlan(id, {
        totalAmount,
        parts: Number(emiParts) || 3,
        frequencyDays: Number(emiFreqDays) || 7,
        title: `${emiParts}-Part Split Plan`,
      });
      if (res?.success) {
        setEmiOpen(false);
        await loadCustomerDetails();
      }
    } finally {
      setCreatingEmi(false);
    }
  };

  const handlePayEmiPart = async (planId, partIndex) => {
    try {
      const res = await apiClient.payInstallmentPart(id, planId, partIndex, "cash");
      if (res?.success) {
        await loadCustomerDetails();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("srutik:ledger-updated"));
        }
      }
    } catch {
      // ignore
    }
  };

  const hasPhone = Boolean(customer.phone && customer.phone !== "No phone number");

  return (
    <div className="min-h-screen bg-[#F4F9FD] dark:bg-[#0D1117] pb-28 overflow-x-hidden relative transition-colors duration-200">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-5 pt-8 pb-6 relative overflow-hidden">
        <div className="max-w-4xl mx-auto relative">
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-5">
              <button onClick={() => router.back()} className="w-9 h-9 bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center cursor-pointer">
                <ArrowLeft size={16} className="text-slate-600 dark:text-slate-300" />
              </button>
              <div className="flex gap-2">
                <button onClick={() => router.push("/voice")} className="w-9 h-9 bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center cursor-pointer">
                  <Mic size={15} className="text-[#1579E6]" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar initials={customer.avatar} color="from-[#1579E6] to-blue-700" size="lg" />
                <div className="min-w-0">
                  <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight font-display truncate">{customer.name}</h1>
                  <p className="text-slate-500 text-xs mt-0.5 truncate">
                    {hasPhone ? customer.phone : t("cmdNoPhone", "No phone number")}
                  </p>
                  <div className="mt-1.5">
                    <RiskBadge level={customer.risk} />
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleTogglePin}
                  title={customer.pinned ? "Unpin regular customer" : "Pin as regular customer"}
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    customer.pinned
                      ? "bg-slate-100 border-slate-200 text-slate-700"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <Star size={14} className={customer.pinned ? "fill-amber-400" : ""} />
                </button>
                <button
                  onClick={() => {
                    setEditName(customer.name);
                    const rawPhone = customer.phone === "No phone number" ? "" : (customer.phone || "");
                    setEditPhone(normalizeIndianPhone10(rawPhone) || rawPhone.replace(/\D/g, "").slice(0, 10));
                    setEditError("");
                    setIsEditing(true);
                  }}
                  className="px-3 py-2 bg-[#F4F9FD] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  {t("custEditInfo", "Edit Info")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-5 pt-5 max-w-4xl mx-auto">
        {/* Balance cards */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={`grid ${customer.advanceBalance > 0 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} gap-2.5 sm:gap-3 mb-5`}
        >
          {[
            { label: t("custToCollect", "To Collect"), val: `₹${customer.pending.toLocaleString("en-IN")}`, color: "text-red-600", bg: "bg-red-50 border-red-200" },
            { label: t("collected", "Collected"), val: `₹${customer.totalPaid.toLocaleString("en-IN")}`, color: "text-emerald-700 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/30" },
            { label: t("custTotalCredit", "Total Credit"), val: `₹${customer.totalCredit.toLocaleString("en-IN")}`, color: "text-[#1579E6] dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/30" },
            ...(customer.advanceBalance > 0
              ? [{ label: t("advanceLabel", "Advance"), val: `₹${customer.advanceBalance.toLocaleString("en-IN")}`, color: "text-[#1579E6] dark:text-blue-300", bg: "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/40" }]
              : []),
          ].map(({ label, val, color, bg }) => (
            <div key={label} className={`rounded-2xl px-2 py-3 sm:p-3 border text-center min-w-0 ${bg}`}>
              <p className={`text-sm font-bold font-display tabular-nums leading-tight truncate ${color}`}>{val}</p>
              <p className="text-[10px] font-bold text-slate-500 tracking-normal mt-1 truncate">{label}</p>
            </div>
          ))}
        </motion.div>

        {/* Payment habit meter */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.05 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-4"
        >
          <RiskMeter level={customer.risk} label={t("custPaymentHabit", "Payment Habit")} />
          {customer.daysOverdue > 0 && (
            <div className="mt-3 flex items-center gap-2 bg-rose-50 dark:bg-rose-950/20 rounded-xl p-2.5 border border-rose-200 dark:border-rose-900/30">
              <AlertCircle size={13} className="text-rose-500" />
              <span className="text-[11px] text-rose-600 font-bold">{customer.daysOverdue} {t("daysOverdue", "days overdue")}</span>
            </div>
          )}
        </motion.div>

        {/* Primary Actions */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="grid grid-cols-3 gap-2 mb-3.5">
          <button
            type="button"
            disabled={(customer.pending || 0) <= 0}
            onClick={handleWhatsAppReminder}
            style={{ backgroundColor: (customer.pending || 0) <= 0 ? "#cbd5e1" : "#5B8F43", color: (customer.pending || 0) <= 0 ? "#64748b" : "#ffffff" }}
            className="py-3 px-2 bg-emerald-600 hover:bg-emerald-700 disabled:cursor-not-allowed text-white font-bold text-[11px] sm:text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
          >
            <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain shrink-0" /> {t("custRemind", "Remind")}
          </button>
          <button
            type="button"
            onClick={() => {
              setPaymentAmount("");
              setPaymentNotes("");
              setPaymentError("");
              setEntryType("payment");
              setIsRecordingPayment(true);
            }}
            style={{ backgroundColor: "#1579E6", color: "#ffffff" }}
            className="py-3 px-2 bg-[#1579E6] hover:bg-[#0D3E7C] text-white font-bold text-[11px] sm:text-xs rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
          >
            <IndianRupee size={13} className="shrink-0" /> {t("custGotPayment", "Got Payment")}
          </button>
          <button
            type="button"
            onClick={() => {
              setPaymentAmount("");
              setPaymentNotes("");
              setPaymentError("");
              setEntryType("credit");
              setIsRecordingPayment(true);
            }}
            style={{ backgroundColor: "#DC2626", color: "#ffffff" }}
            className="py-3 px-2 bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] sm:text-xs rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
          >
            <TrendingDown size={13} className="shrink-0" /> {t("custGiveUdhaar", "Give Udhaar")}
          </button>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.12 }} className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            disabled={!hasPhone}
            onClick={() => hasPhone && window.open(`tel:${customer.phone}`, "_self")}
            className="w-full py-2.5 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-45 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Phone size={12} /> {t("custCall", "Call")}
          </button>
          <button
            onClick={() => {
              setCopiedUpi(false);
              setIsQrOpen(true);
            }}
            className="w-full py-2.5 px-2 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/40 text-[#1579E6] dark:text-blue-400 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-blue-50/40 transition-colors whitespace-nowrap"
          >
            <QrCode size={13} /> {t("custUpiQr", "UPI QR")}
          </button>
          <button
            onClick={() => {
              setReceiptEntry(null);
              setStatementMode("statement");
              setStatementOpen(true);
            }}
            className="w-full py-2.5 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <FileText size={13} /> {t("custBillHisab", "Bill / Hisab")}
          </button>
          <button
            onClick={handleCopyPassbook}
            className="w-full py-2.5 px-2 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-50/40 transition-colors whitespace-nowrap"
          >
            <Share2 size={13} /> {passbookCopied ? t("linkCopiedStatus", "Link Copied ✓") : t("custShareKhata", "Share Khata")}
          </button>
        </motion.div>

        {/* Payment Habit & Max Udhaar Limit */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          {mlProfile && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1579E6] dark:text-blue-400">
                  <Sparkles size={13} /> {t("custPaymentReliability", "Payment Reliability")}
                </span>
                <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                  {mlProfile.onTimeProbability !== null
                    ? `${mlProfile.onTimeProbability}% ${t("custTimelyPayChance", "Timely Pay Chance")}`
                    : t("custAwaitingPayment", "Awaiting first payment")}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {mlProfile.segment}
                {mlProfile.expectedRecoveryDays != null
                  ? ` · ${t("custUsuallyClears", "Usually clears in")} ~${mlProfile.expectedRecoveryDays}d`
                  : ""}
              </p>
              {mlProfile.bestReminderWindow && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t("custBestRemindTime", "Best time to remind")}: {mlProfile.bestReminderWindow}
                </p>
              )}
              <p className="text-[11px] text-[#1579E6] dark:text-blue-400 font-medium">
                {mlProfile.recommendedAction}
              </p>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                <ShieldCheck size={13} className="text-emerald-700 shrink-0" /> {t("custMaxUdhaarLimit", "Max Udhaar Limit")}
              </span>
              <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                {customer.creditLimit > 0 ? Math.min(100, Math.round((customer.pending / customer.creditLimit) * 100)) : 0}% {t("usedPercentLabel", "used")}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  customer.pending >= customer.creditLimit
                    ? "bg-rose-500"
                    : customer.pending >= customer.creditLimit * 0.8
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(100, Math.round((customer.pending / Math.max(1, customer.creditLimit)) * 100))}%` }}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  value={creditLimitInput}
                  onChange={(e) => setCreditLimitInput(e.target.value)}
                  className="w-full pl-6 pr-3 py-2.5 sm:py-2 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#1579E6]"
                />
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveCreditLimit}
                  disabled={savingLimit}
                  className="px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                >
                  {savingLimit ? "..." : t("custSaveLimit", "Save Limit")}
                </button>
                <button
                  type="button"
                  onClick={() => router.push(`/passbook/${customer.passbookToken}`)}
                  className="px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-[#1579E6] cursor-pointer whitespace-nowrap"
                >
                  {t("custPassbook", "Passbook")}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Part Payment / Split Plans */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <Split size={13} className="text-[#1579E6] shrink-0" /> {t("custPartPayment", "Part Payment / Kisht")} ({installments.length})
            </span>
            <button
              type="button"
              onClick={() => setEmiOpen((v) => !v)}
              className="text-xs font-bold text-[#1579E6] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              {emiOpen ? t("close", "Close") : t("custSplitParts", "+ Split Into Parts")}
            </button>
          </div>

          {emiOpen && (
            <form onSubmit={handleCreateEmiPlan} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="number"
                value={emiAmount}
                onChange={(e) => setEmiAmount(e.target.value)}
                placeholder="Total ₹"
                className="px-2.5 py-2 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              />
              <select
                value={emiParts}
                onChange={(e) => setEmiParts(Number(e.target.value))}
                className="px-2.5 py-2 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {[2, 3, 4, 6].map((p) => (
                  <option key={p} value={p}>{p} {t("partsLabel", "Parts")}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creatingEmi}
                className="py-2 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer"
              >
                {creatingEmi ? "..." : t("createSplitBtn", "Create Split")}
              </button>
            </form>
          )}

          {installments.length > 0 && (
            <div className="space-y-2.5">
              {installments.map((plan) => (
                <div key={plan._id} className="p-3 rounded-xl bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">{plan.title}</span>
                    <span className="font-bold tabular-nums text-[#1579E6]">
                      ₹{Number(plan.totalAmount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {(plan.parts || []).map((pt, idx) => (
                      <div key={idx} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
                        <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                          #{idx + 1} · ₹{Number(pt.amount || 0).toLocaleString("en-IN")} ({pt.dueDate})
                        </span>
                        {pt.status === "paid" ? (
                          <span className="font-bold text-emerald-700">{t("paidStatus", "Paid")}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePayEmiPart(plan._id, idx)}
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            {t("collectBtn", "Collect")}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Promise-to-Pay Tracker */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.13 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-5"
        >
          <div className="flex items-center justify-between mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <CalendarClock size={13} className="text-[#1579E6]" /> {t("custPromiseTitle", "Payment Vaada (Promise Date)")}
            </span>
            {promiseSaved && <span className="text-[11px] font-bold text-emerald-700">{t("savedStatus", "Saved ✓")}</span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
            <input
              type="date"
              value={promiseDate}
              onChange={(e) => setPromiseDate(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
            />
            <input
              type="text"
              value={promiseNote}
              onChange={(e) => setPromiseNote(e.target.value)}
              placeholder={t("promiseNotePlaceholder", "Note (e.g. Salary day)")}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
            />
          </div>
            <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleSavePromise(false)}
              disabled={savingPromise}
              className="flex-1 py-2.5 sm:py-2 rounded-lg bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingPromise ? t("assistantSaving", "Saving...") : t("custSavePromise", "Save Promise")}
            </button>
            {(customer.promiseDate || promiseDate) && (
              <button
                type="button"
                onClick={() => handleSavePromise(true)}
                className="px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 hover:text-rose-500 cursor-pointer"
              >
                {t("cancel", "Clear")}
              </button>
            )}
          </div>
        </motion.div>

        {/* Transactions timeline list */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <div className="flex items-center justify-between mb-3 px-0.5">
            <h2 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest font-display">{t("custTxHistory", "Transaction History")}</h2>
          </div>
          <Card className="p-4 mb-5">
            {customer.transactions.length === 0 ? (
              <div className="text-center py-6 text-slate-400 text-xs font-medium uppercase tracking-widest">{t("custNoEntries", "No entries recorded")}</div>
            ) : (
              customer.transactions.map((tx) => (
                <TxRow
                  key={tx.id}
                  tx={tx}
                  onReceipt={(row) => {
                    setReceiptEntry(row);
                    setStatementMode("receipt");
                    setStatementOpen(true);
                  }}
                  onEdit={openEditEntry}
                  onDelete={handleDeleteEntry}
                />
              ))
            )}
          </Card>
        </motion.div>

        {/* Reminder timeline list */}
        {customer.reminders && customer.reminders.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 }}>
            <h2 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest font-display mb-3 px-0.5">{t("reminderHistoryTitle", "Reminder History")}</h2>
            <div className="space-y-3">
              {customer.reminders.map(r => (
                <div key={r.id} className="bg-white dark:bg-slate-900 rounded-xl p-3.5 border border-slate-100 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(0,0,0,0.01)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">{r.sentAt}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded border tracking-normal ${
                      r.status === "delivered" ? "bg-blue-50/70 text-[#1579E6] border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/40" :
                      r.status === "read" ? "bg-emerald-50/70 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/40" : 
                      "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    }`}>{r.status}</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">&ldquo;{r.message}&rdquo;</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Edit Drawer slide-up */}
      <AnimatePresence>
        {isEditing && (
          <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.45 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditing(false)}
              className="fixed inset-0 bg-black"
            />
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-lg sm:rounded-2xl bg-white dark:bg-slate-900 rounded-t-[24px] p-5 pb-10 sm:pb-6 shadow-2xl border border-slate-100 dark:border-slate-800/80 max-h-[85vh] overflow-y-auto"
            >
              <div className="w-12 h-1 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-5" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight font-display mb-0.5">{t("editCustTitle", "Edit Customer Details")}</h3>
              <p className="text-xs text-slate-500 mb-5">{t("editCustSub", "Update customer name and mobile number.")}</p>

              {editError && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold p-3 rounded-xl mb-4">
                  {editError}
                </div>
              )}

              <div className="space-y-4 mb-6">
                <div>
                  <label htmlFor="edit-customer-name" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("fullNameLabel", "Full Name")}</label>
                  <input
                    id="edit-customer-name"
                    type="text"
                    value={editName}
                    onChange={(e) => {
                      setEditError("");
                      setEditName(e.target.value);
                    }}
                    placeholder={t("enterFullName", "Enter full name")}
                    className="w-full px-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-xs font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="edit-customer-phone" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("phoneNumberLabel", "Phone Number")}</label>
                  <input
                    id="edit-customer-phone"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={10}
                    autoComplete="tel-national"
                    value={editPhone}
                    onChange={(e) => {
                      setEditError("");
                      setEditPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                    }}
                    placeholder={t("enter10DigitPhone", "Enter 10-digit mobile number")}
                    className="w-full px-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-xs font-semibold outline-none focus:border-[#1579E6] transition-colors"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs rounded-xl cursor-pointer"
                >
                  {t("cancel", "Cancel")}
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className="flex-1 py-2.5 bg-[#1579E6] hover:bg-[#0D3E7C] text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center transition-colors"
                >
                  {savingEdit ? t("savingText", "Saving...") : t("saveChangesBtn", "Save Changes ✓")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cash Payment Drawer slide-up */}
      <AnimatePresence>
        {isRecordingPayment && (
          <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.45 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsRecordingPayment(false)}
              className="fixed inset-0 bg-black"
            />
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-lg sm:rounded-2xl bg-white dark:bg-slate-900 rounded-t-[24px] p-5 pb-10 sm:pb-6 shadow-2xl border border-slate-100 dark:border-slate-800/80 max-h-[85vh] overflow-y-auto"
            >
              <div className="w-12 h-1 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-5" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight font-display mb-0.5">
                {entryType === 'payment' ? t("recordPaymentTitle", "Record Payment") : t("giveCreditTitle", "Give Credit")}
              </h3>
              <p className="text-xs text-slate-500 mb-5">
                {customer.name}
              </p>

              {paymentError && (
                <div className="bg-red-500/5 border border-red-500/10 text-red-500 text-xs font-semibold p-3 rounded-lg mb-4">
                  {paymentError}
                </div>
              )}

              <div className="space-y-4 mb-6">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">{t("voiceCustomer", "Customer")}</label>
                  <input
                    type="text"
                    value={customer.name}
                    disabled
                    className="w-full px-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-500 text-xs font-semibold outline-none cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">{t("amountLabel", "Amount (₹)")}</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="500"
                      className="w-full pl-8 pr-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-xs font-semibold outline-none focus:border-[#1579E6] transition-all tabular-nums"
                    />
                  </div>
                </div>
                {entryType === 'payment' && (
                  <div>
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">{t("paymentModeLabel", "Payment Mode")}</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "cash", label: t("modeCash", "Cash") },
                        { id: "upi", label: t("modeUpi", "UPI") },
                        { id: "bank", label: t("modeBank", "Bank") },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMode(m.id)}
                          className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            paymentMode === m.id
                              ? "bg-[#1579E6] text-white border-[#1579E6]"
                              : "bg-[#F4F9FD] dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">{t("noteLabel", "Notes")}</label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder={t("noteLabel", "Note")}
                    className="w-full px-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-xs font-semibold outline-none focus:border-[#1579E6] transition-all"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsRecordingPayment(false)}
                  className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs rounded-xl cursor-pointer outline-none focus:outline-none"
                >
                  {t("cancel", "Cancel")}
                </button>
                <button
                  onClick={handleSavePayment}
                  disabled={savingPayment}
                  className={`flex-1 py-2.5 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center outline-none focus:outline-none transition-colors ${
                    entryType === 'payment' ? 'bg-[#1579E6] hover:bg-[#0D3E7C]' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {savingPayment ? t("savingText", "Saving...") : t("saveEntryBtn", "Save Entry")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Slide-Up Message Review & Verification Drawer */}
      <AnimatePresence>
        {isReminderOpen && (
          <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.45 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsReminderOpen(false)}
              className="fixed inset-0 bg-black"
            />
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-lg sm:rounded-2xl bg-white dark:bg-slate-900 rounded-t-[24px] p-5 pb-10 sm:pb-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[85vh] overflow-y-auto"
            >
              <div className="w-12 h-1 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-5" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight font-display mb-0.5">{t("verifyReminderTitle", "Verify Reminder Message")}</h3>
              <p className="text-xs text-slate-500 mb-5">{customer.name}</p>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest block mb-1.5">{t("reminderMsgStyle", "Message Style")}</label>
                  <div className="flex gap-2">
                    {[
                      { id: "friendly", label: t("toneFriendly", "Friendly") },
                      { id: "firm", label: t("toneFirm", "Firm") },
                      { id: "urgent", label: t("toneUrgent", "Urgent") },
                    ].map(tone => (
                      <button
                        key={tone.id}
                        onClick={() => handleToneChange(tone.id)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer outline-none focus:outline-none ${
                          reminderTone === tone.id
                            ? "bg-[#1579E6] text-white border-[#1579E6] shadow-sm"
                            : "bg-[#F4F9FD] dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        {tone.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest block mb-1.5">{t("noteLabel", "Message")}</label>
                  <textarea
                    rows={6}
                    value={reminderMsg}
                    onChange={(e) => setReminderMsg(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-xs font-semibold outline-none focus:border-[#1579E6] transition-colors resize-none leading-relaxed font-sans"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsReminderOpen(false)}
                  className="flex-1 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs rounded-xl cursor-pointer outline-none"
                >
                  {t("cancel", "Cancel")}
                </button>
                <button
                  onClick={handleSendReminder}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5 outline-none transition-colors border-0"
                >
                  <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> {t("sendReminder", "Send Reminder")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Dynamic UPI Payment QR Code Modal */}
      <AnimatePresence>
        {isQrOpen && (() => {
          const upiId = (user?.upiId || (typeof window !== "undefined" ? localStorage.getItem("srutik_upi_id") : "") || "").trim();
          const hasValidUpi = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upiId);
          const shopName = user?.shopName || "Srutik Store";
          const amount = customer.pending > 0 ? customer.pending : "";
          const upiUrl = hasValidUpi
            ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}${amount ? `&am=${amount}` : ""}&cu=INR&tn=${encodeURIComponent(`Settlement for ${customer.name}`)}`
            : "";

          const copyLink = async () => {
            if (!upiUrl) return;
            try {
              await navigator.clipboard.writeText(upiUrl);
              setCopiedUpi(true);
              setTimeout(() => setCopiedUpi(false), 2000);
            } catch {
              // ignore clipboard errors
            }
          };

          return (
            <motion.div
              key="upi-qr-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsQrOpen(false)}
              className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                key="upi-qr-card"
                initial={{ opacity: 0, scale: 0.94, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 8 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xs bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xl text-center"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">{t("scanToPayTitle", "Scan to Pay")}</h3>
                  <button
                    onClick={() => setIsQrOpen(false)}
                    aria-label={t("close", "Close")}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {hasValidUpi ? (
                  <>
                    <div className="inline-block p-4 bg-white rounded-2xl border border-slate-200 mb-4">
                      <QRCodeSVG value={upiUrl} size={180} level="M" />
                    </div>

                    <p className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white">
                      {amount ? `₹${Number(amount).toLocaleString("en-IN")}` : t("upiCollectPrompt", "UPI")}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                      {shopName} · {upiId}
                    </p>

                    <button
                      onClick={copyLink}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedUpi ? <CheckCircle size={14} /> : <Copy size={14} />}
                      {copiedUpi ? t("linkCopiedStatus", "Link Copied ✓") : t("copyUpiId", "Copy UPI ID")}
                    </button>
                  </>
                ) : (
                  <div className="space-y-4 py-2">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t("stmtNoUpiHint", "Add your shop UPI ID in Settings to generate payment QRs.")}
                    </p>
                    <button
                      onClick={() => {
                        setIsQrOpen(false);
                        router.push("/settings");
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      {t("navSettings", "Settings")}
                    </button>
                  </div>
                )}
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Edit Entry Modal */}
      <AnimatePresence>
        {editingEntry && (
          <motion.div
            key="edit-entry-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditingEntry(null)}
            className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              key="edit-entry-card"
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t("editTxTitle", "Edit Transaction")}</h3>
                <button
                  onClick={() => setEditingEntry(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">{t("amountLabel", "Amount (₹)")}</label>
                  <input
                    type="number"
                    value={editEntryAmount}
                    onChange={(e) => setEditEntryAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">{t("entryTypeCredit", "Type")}</label>
                  <select
                    value={editEntryType}
                    onChange={(e) => setEditEntryType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="credit">{t("assistantShortCredit", "Credit")}</option>
                    <option value="payment">{t("assistantShortPayment", "Payment")}</option>
                  </select>
                </div>
              </div>
              {editEntryType === "payment" && (
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">{t("paymentModeLabel", "Payment Mode")}</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "cash", label: t("modeCash", "Cash") },
                      { id: "upi", label: t("modeUpi", "UPI") },
                      { id: "bank", label: t("modeBank", "Bank") },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEditEntryMode(m.id)}
                        className={`py-1.5 rounded-lg text-xs font-bold uppercase border cursor-pointer ${
                          editEntryMode === m.id
                            ? "bg-[#1579E6] text-white border-[#1579E6]"
                            : "bg-[#F4F9FD] dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">{t("noteLabel", "Note")}</label>
                <input
                  type="text"
                  value={editEntryNote}
                  onChange={(e) => setEditEntryNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4F9FD] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setEditingEntry(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 cursor-pointer"
                >
                  {t("cancel", "Cancel")}
                </button>
                <button
                  onClick={handleSaveEntryEdit}
                  disabled={savingEntryEdit}
                  className="flex-1 py-2.5 rounded-xl bg-[#1579E6] hover:bg-[#0D3E7C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingEntryEdit ? t("savingText", "Saving...") : t("saveChangesBtn", "Save Changes ✓")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Statement / Receipt Modal */}
      <StatementModal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        customer={customer}
        shopName={user?.shopName || "Srutik Store"}
        upiId={(user?.upiId || (typeof window !== "undefined" ? localStorage.getItem("srutik_upi_id") : "") || "").trim()}
        mode={statementMode}
        entry={receiptEntry}
      />

      {/* Undo Soft Delete Toast */}
      <AnimatePresence>
        {deletedTx && (
          <motion.div
            key="undo-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900 text-white shadow-xl border border-slate-700"
          >
            <span className="text-xs font-semibold">
              {t("deletedEntryMsg", "Deleted entry")} · ₹{Number(deletedTx.amount).toLocaleString("en-IN")}
            </span>
            <button
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              <RotateCcw size={12} /> {t("undoBtn", "Undo")}
            </button>
            <button
              onClick={() => setDeletedTx(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label={t("close", "Close")}
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
