"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { MessageCircle, Check, CheckCheck, Clock, Send, Bell, Zap, Plus, X, Edit3, ArrowRight, User, Trash2, SkipForward, ListChecks } from "lucide-react";
import { Avatar, FloatingBlobs } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { getMultilingualReminder, normalizeLangCode } from "@/lib/languages";
import { toISTDateKey } from "@/lib/istDate";
import { useT } from "@/lib/i18n";

const TEMPLATE_TONES = [
  { id: "polite", label: "Polite" },
  { id: "reminder", label: "Reminder" },
  { id: "firm", label: "Firm" },
];

function StatusIcon({ status }) {
  if (status === "delivered") return <CheckCheck size={13} className="text-blue-400" />;
  if (status === "read") return <CheckCheck size={13} className="text-emerald-500" />;
  if (status === "sent") return <Check size={13} className="text-slate-400" />;
  return <Clock size={13} className="text-slate-500" />;
}

function ReminderCard({ r, i, onEdit, onRefresh, onDelete }) {
  const statusDot = {
    delivered: "bg-blue-500",
    read: "bg-emerald-500",
    sent: "bg-slate-400",
    pending: "bg-slate-500",
  };

  const handleResend = async () => {
    try {
      if (r.customerId) {
        const response = await apiClient.sendReminder(r.customerId, r.entryId, r.tone || "friendly", r.message);
        if (response.success && response.data && response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
          if (onRefresh) onRefresh();
        }
      }
    } catch (err) {
      console.warn("Could not resend live reminder.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05 }}
      className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden mb-3"
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <Avatar initials={r.avatar} size="sm" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{r.customer}</p>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${statusDot[r.status] || "bg-slate-400"}`} />
                <StatusIcon status={r.status} />
                <span className="text-[10px] text-slate-400 dark:text-slate-500 capitalize font-semibold">{r.status}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold tabular-nums text-red-600">₹{r.amount.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-slate-300 dark:text-slate-700">•</span>
              <span className="text-[10px] text-rose-500 dark:text-rose-400 font-medium tabular-nums">{r.daysOverdue}d overdue</span>
              <span className="text-[10px] text-slate-300 dark:text-slate-700">•</span>
              <div className="flex items-center gap-1">
                <MessageCircle size={9} className="text-emerald-500 dark:text-emerald-400" />
                <span className="text-[10px] text-slate-400 dark:text-slate-500">{r.channel}</span>
              </div>
            </div>

            {/* WhatsApp-style bubble */}
            <div className="bg-green-50/50 dark:bg-emerald-950/20 rounded-2xl rounded-tl-sm p-3 mb-2 border border-green-50/30 dark:border-emerald-900/10">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{r.message}</p>
              <div className="flex items-center justify-end gap-1 mt-1">
                <span className="text-[9px] text-slate-400 dark:text-slate-500">{r.sentAt}</span>
                <StatusIcon status={r.status} />
              </div>
            </div>

            <div className="flex gap-2">
              <button 
                onClick={handleResend} 
                className="flex-[2] py-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors outline-none"
              >
                <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> {r.resendLabel || "Resend"}
              </button>
              <button 
                onClick={() => onEdit(r)} 
                className="flex-[2] py-2 text-[11px] font-bold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors outline-none"
              >
                <Edit3 size={11} /> {r.editSendLabel || "Edit & Send"}
              </button>
              <button 
                onClick={() => onDelete(r.id)} 
                className="flex-[0.6] py-2 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-xl flex items-center justify-center cursor-pointer transition-colors border-0 outline-none"
                title="Delete Reminder Log"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function RemindersPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, lang: appLang } = useT();
  const [reminders, setReminders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const activeLang = normalizeLangCode(appLang || user?.language || "en");

  // Manual Creation States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedCust, setSelectedCust] = useState(null);
  const [custBalance, setCustBalance] = useState(0);
  const [createTone, setCreateTone] = useState("polite");
  const createLang = activeLang;
  const [createMsg, setCreateMsg] = useState("");
  const [createError, setCreateError] = useState("");

  // Follow-Up Queue Stepper
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);
  const queueLang = activeLang;
  const [queueTone, setQueueTone] = useState("polite");
  const [queueDraft, setQueueDraft] = useState("");

  // Manual Editing States
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [editMsg, setEditMsg] = useState("");
  const [editError, setEditError] = useState("");

  const selectedCustHasDue = Boolean(
    selectedCust && Number(selectedCust.totalOwed || 0) > 0 && Number(custBalance || 0) > 0
  );

  async function loadReminders() {
    try {
      const response = await apiClient.getReminders();
      const items = response.data && response.data.items ? response.data.items : null;
      if (response.success && items) {
        const mapped = items.map(r => {
          const customerName = r.customerId ? r.customerId.name : 'Unknown';
          const initials = customerName.split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().substring(0, 2);
          return {
            id: r._id,
            customerId: r.customerId ? r.customerId._id : null,
            entryId: r.entryId ? r.entryId._id : null,
            customer: customerName,
            avatar: initials,
            amount: r.snapshot && r.snapshot.amount !== null ? r.snapshot.amount : (r.customerId ? (r.customerId.totalOwed || 0) : 0),
            message: r.message,
            channel: r.channel || 'WhatsApp',
            sentAt: new Date(r.sentAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
            status: r.status || 'sent',
            tone: r.tone || 'friendly',
            daysOverdue: r.customerId && r.customerId.riskScore === 'high' ? 12 : 2
          };
        });
        setReminders(mapped);
      }
    } catch (err) {
      console.warn("Could not fetch sent reminders.");
    } finally {
      setLoading(false);
    }
  }

  async function loadCustomers() {
    try {
      const response = await apiClient.getCustomers();
      if (response.success && response.data) {
        const list = Array.isArray(response.data) ? response.data : (response.data.items || []);
        setCustomers(list.filter(c => c.isActive !== false));
      }
    } catch (err) {
      console.warn("Could not load customers for dropdown");
    }
  }

  useEffect(() => {
    if (authLoading || !user) return;
    loadReminders();
    loadCustomers();
  }, [authLoading, user?.id, user?._id]);

  // Smart Template Generator (12 Indian Languages)
  const generatePresetMessage = (customerName, amount, tone, lang = createLang) => {
    const shopName = user?.shopName || "Srutik Store";
    return getMultilingualReminder(lang, customerName, amount, shopName, tone);
  };

  // Prioritize Follow-Up Queue: promiseDate <= today, then risk score, then balance
  const todayIso = toISTDateKey(new Date());
  const riskWeight = { high: 3, medium: 2, low: 1 };
  const followUpQueue = [...customers]
    .filter((c) => Number(c.totalOwed || 0) > 0)
    .sort((a, b) => {
      const aProm = a.promiseDate && a.promiseDate <= todayIso ? 1 : 0;
      const bProm = b.promiseDate && b.promiseDate <= todayIso ? 1 : 0;
      if (aProm !== bProm) return bProm - aProm;
      const rDiff = (riskWeight[b.riskScore] || 1) - (riskWeight[a.riskScore] || 1);
      if (rDiff !== 0) return rDiff;
      return Number(b.totalOwed || 0) - Number(a.totalOwed || 0);
    });

  const activeQueueCust = followUpQueue[queueIndex] || null;

  useEffect(() => {
    if (queueOpen && activeQueueCust) {
      setQueueDraft(
        getMultilingualReminder(
          queueLang,
          activeQueueCust.name,
          activeQueueCust.totalOwed || 0,
          user?.shopName || "Srutik Store",
          queueTone
        )
      );
    }
  }, [queueOpen, queueIndex, queueLang, queueTone, activeQueueCust?._id, user?.shopName]);

  const handleQueueSendNext = async () => {
    if (!activeQueueCust) return;
    try {
      const res = await apiClient.sendReminder(activeQueueCust._id, null, queueTone, queueDraft, queueLang);
      if (res?.data?.whatsappLink) {
        window.open(res.data.whatsappLink, "_blank");
      }
      loadReminders();
    } catch {
      // continue stepping even if offline
    }
    if (queueIndex + 1 < followUpQueue.length) {
      setQueueIndex((i) => i + 1);
    } else {
      setQueueOpen(false);
      setQueueIndex(0);
    }
  };

  const handleSelectCustomer = (custId) => {
    setCreateError("");
    const cust = customers.find(c => c._id === custId);
    if (cust) {
      setSelectedCust(cust);
      setCustBalance(cust.totalOwed || 0);
      const initialMsg = generatePresetMessage(cust.name, cust.totalOwed || 0, createTone, createLang);
      setCreateMsg(initialMsg);
    } else {
      setSelectedCust(null);
      setCustBalance(0);
      setCreateMsg("");
    }
  };

  const handleToneChange = (tone) => {
    setCreateTone(tone);
    if (selectedCust) {
      setCreateMsg(generatePresetMessage(selectedCust.name, custBalance, tone, createLang));
    }
  };

  const handleCustomBalanceChange = (val) => {
    setCreateError("");
    const amountNum = parseFloat(val) || 0;
    setCustBalance(amountNum);
    if (selectedCust) {
      setCreateMsg(generatePresetMessage(selectedCust.name, amountNum, createTone, createLang));
    }
  };

  const handleCreateSubmit = async () => {
    if (!selectedCust) return;
    if (!selectedCustHasDue) {
      setCreateError(
        Number(selectedCust.totalOwed || 0) <= 0
          ? `${selectedCust.name} has ₹0 pending balance.`
          : "Reminder amount must be greater than ₹0."
      );
      return;
    }
    setCreateError("");
    try {
      const response = await apiClient.sendReminder(selectedCust._id, null, createTone, createMsg, createLang);
      if (response.success && response.data) {
        if (response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
        }
        setIsCreateOpen(false);
        setSelectedCust(null);
        setCustBalance(0);
        setCreateMsg("");
        setCreateError("");
        loadReminders();
      }
    } catch (err) {
      setCreateError(err?.message || "Failed to send reminder.");
    }
  };

  const handleEditClick = (reminder) => {
    setEditingReminder(reminder);
    setEditMsg(reminder.message);
    setEditError("");
    setIsEditOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!editingReminder) return;
    setEditError("");
    try {
      const response = await apiClient.sendReminder(
        editingReminder.customerId,
        editingReminder.entryId,
        editingReminder.tone,
        editMsg
      );
      if (response.success && response.data) {
        if (response.data.whatsappLink) {
          window.open(response.data.whatsappLink, '_blank');
        }
        setIsEditOpen(false);
        setEditingReminder(null);
        setEditMsg("");
        setEditError("");
        // Reload history
        loadReminders();
      }
    } catch (err) {
      setEditError(err?.message || "Failed to update and send reminder.");
    }
  };

  const handleDeleteReminder = async (reminderId) => {
    try {
      const response = await apiClient.deleteReminder(reminderId);
      if (response.success) {
        loadReminders();
      }
    } catch (err) {
      console.error("Failed to delete reminder:", err.message);
    }
  };

  const stats = [
    { label: "Sent Today", value: reminders.length, icon: Send, color: "text-blue-500 bg-blue-50 dark:bg-blue-950/30" },
    { label: "Delivered", value: reminders.filter(r=>r.status==="delivered").length, icon: CheckCheck, color: "text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" },
    { label: "Pending", value: reminders.filter(r=>r.status==="pending").length, icon: Clock, color: "text-slate-600 bg-slate-100" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 relative transition-colors duration-200">
      <FloatingBlobs />
      <div className="relative z-10 px-4 lg:px-8 pt-8 lg:pt-10 pb-4 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">{t("remindersTitle", "Payment Reminders")}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{reminders.length} reminder{reminders.length !== 1 ? 's' : ''} sent</p>
          </div>
          <motion.button 
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setCreateError("");
              setIsCreateOpen(true);
            }}
            className="flex items-center gap-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm cursor-pointer border-0 outline-none"
          >
            <Plus size={14} /> New Reminder
          </motion.button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 text-center">
              <div className={`w-8 h-8 rounded-xl ${color} flex items-center justify-center mx-auto mb-1.5`}>
                <Icon size={15} />
              </div>
              <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">{value}</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold tracking-normal">{label}</p>
            </div>
          ))}
        </div>

        {/* Follow-Up Queue Stepper Launch Card */}
        {followUpQueue.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 mb-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 flex items-center justify-center shrink-0">
                  <ListChecks size={18} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Follow-Up Queue ({followUpQueue.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sorted by payment vaada date & pending amount
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setQueueIndex(0);
                  setQueueOpen((v) => !v);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {queueOpen ? "Close" : "Start Queue"}
              </button>
            </div>

            {queueOpen && activeQueueCust && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold tracking-normal text-slate-400">
                      Customer {queueIndex + 1} of {followUpQueue.length}
                      {activeQueueCust.promiseDate && activeQueueCust.promiseDate <= todayIso ? " · Vaada Due" : ""}
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeQueueCust.name}: ₹{Number(activeQueueCust.totalOwed || 0).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {activeQueueCust.riskScore === "high" ? "Follow Up" : activeQueueCust.riskScore === "medium" ? "Watch" : "Regular"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {TEMPLATE_TONES.map((tn) => (
                    <button
                      key={tn.id}
                      type="button"
                      onClick={() => setQueueTone(tn.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        queueTone === tn.id
                          ? "bg-slate-900 text-white border-transparent"
                          : "bg-[#F6F8FB] text-slate-600 border-slate-200"
                      }`}
                    >
                      {tn.id === "polite" ? t("tonePolite", "Polite") : tn.id === "firm" ? t("toneFirm", "Firm") : t("toneFriendly", tn.label)}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={4}
                  value={queueDraft}
                  onChange={(e) => setQueueDraft(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 resize-none focus:outline-none focus:border-[#1D4ED8]"
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (queueIndex + 1 < followUpQueue.length) setQueueIndex((i) => i + 1);
                      else setQueueOpen(false);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward size={13} /> Skip
                  </button>
                  <button
                    type="button"
                    onClick={handleQueueSendNext}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" />
                    {queueIndex + 1 < followUpQueue.length ? "Send & Next" : "Send & Finish"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Reminder list with zero-state checker */}
        {loading ? (
          <div className="text-center py-16">
            <Clock size={28} className="mx-auto mb-3 animate-spin text-slate-400" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Loading history...</p>
          </div>
        ) : reminders.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-5">
            <Bell size={32} className="mx-auto mb-3 opacity-30 text-slate-400" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No reminders sent yet</p>
            <p className="text-[11px] text-slate-500 mt-1 max-w-[220px] mx-auto leading-relaxed">Send a gentle WhatsApp reminder from above or customer khata.</p>
          </div>
        ) : (
          reminders.map((r, i) => (
            <ReminderCard 
              key={r.id || i} 
              r={r} 
              i={i} 
              onEdit={handleEditClick} 
              onRefresh={loadReminders} 
              onDelete={handleDeleteReminder}
            />
          ))
        )}
      </div>

      {/* Slide-Up Drawer for Create Reminder */}
      <AnimatePresence>
        {isCreateOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCreateOpen(false)}
              className="fixed inset-0 bg-black/60 z-[80]"
            />
            <div className="fixed inset-0 z-[81] flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-[32px] sm:rounded-2xl p-6 pb-10 sm:pb-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-6" />
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">New WhatsApp Reminder</h3>
                <button 
                  onClick={() => setIsCreateOpen(false)}
                  aria-label="Close new reminder drawer"
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-6 font-medium">Choose customer, language & message before sending.</p>

              <div className="space-y-4 mb-6">
                <div>
                  <label htmlFor="rem-customer" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Select Customer</label>
                  <select
                    id="rem-customer"
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    value={selectedCust?._id || ""}
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] cursor-pointer"
                  >
                    <option value="" disabled className="bg-white dark:bg-slate-900 text-slate-400">-- Select Customer --</option>
                    {customers.map(c => (
                      <option key={c._id} value={c._id} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                        {c.name} {c.phone ? `(${c.phone})` : ""} - Pending: ₹{(c.totalOwed || 0).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedCust && !selectedCustHasDue && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                    {Number(selectedCust.totalOwed || 0) <= 0
                      ? `${selectedCust.name} has ₹0 pending balance. Payment reminders can only be sent when a balance is due.`
                      : "Enter a reminder amount greater than ₹0 to send a payment reminder."}
                  </div>
                )}

                {createError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {createError}
                  </div>
                )}

                {selectedCust && (
                  <>
                    <div>
                      <label htmlFor="rem-amount" className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Remind Amount (₹)</label>
                      <input
                        id="rem-amount"
                        type="number"
                        value={custBalance}
                        onChange={(e) => handleCustomBalanceChange(e.target.value)}
                        placeholder="Enter amount"
                        className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">{t("reminderMsgStyle", "Message Style")}</label>
                      <div className="flex gap-2">
                        {TEMPLATE_TONES.map((tn) => (
                          <button
                            key={tn.id}
                            type="button"
                            onClick={() => handleToneChange(tn.id)}
                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                              createTone === tn.id
                                ? "bg-[#1D4ED8] text-white border-transparent shadow-sm"
                                : "bg-[#F6F8FB] text-slate-600 border-slate-200"
                            }`}
                          >
                            {tn.id === "polite" ? t("tonePolite", "Polite") : tn.id === "firm" ? t("toneFirm", "Firm") : t("toneFriendly", tn.label)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Editable Custom Message */}
                    <div>
                      <label htmlFor="rem-msg" className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1.5">Reminder Message (Editable)</label>
                      <textarea
                        id="rem-msg"
                        rows={6}
                        value={createMsg}
                        onChange={(e) => setCreateMsg(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-white text-xs font-semibold outline-none focus:border-[#1D4ED8] transition-colors resize-none leading-relaxed font-sans"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsCreateOpen(false)}
                  className="flex-1 py-3.5 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold text-xs rounded-xl shadow-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-transparent border-solid outline-none"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateSubmit}
                  disabled={!selectedCustHasDue}
                  className={`flex-1 py-3.5 font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all border-0 outline-none focus:outline-none ${
                    selectedCustHasDue
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100 dark:shadow-none"
                      : "bg-slate-200 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-800/60 shadow-none cursor-not-allowed"
                  }`}
                >
                  <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> Send & Save
                </button>
              </div>
            </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Slide-Up Drawer for Edit Reminder */}
      <AnimatePresence>
        {isEditOpen && editingReminder && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditOpen(false)}
              className="fixed inset-0 bg-black/60 z-[80]"
            />
            <div className="fixed inset-0 z-[81] flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-[32px] sm:rounded-2xl p-6 pb-10 sm:pb-6 shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-6" />
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Edit & Resend Reminder</h3>
                <button 
                  onClick={() => setIsEditOpen(false)}
                  aria-label="Close edit reminder drawer"
                  className="w-8 h-8 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mb-6 font-medium">Modify the reminder text manually before resending.</p>

              <div className="space-y-4 mb-6">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1">Customer</span>
                  <p className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-1.5 bg-[#F6F8FB] dark:bg-slate-800 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                    <User size={14} className="text-slate-400" /> {editingReminder.customer} (Pending: ₹{editingReminder.amount.toLocaleString()})
                  </p>
                </div>

                {editError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {editError}
                  </div>
                )}

                <div>
                  <label htmlFor="rem-edit-msg" className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-normal block mb-1.5">Reminder Message (Editable)</label>
                  <textarea
                    id="rem-edit-msg"
                    rows={6}
                    value={editMsg}
                    onChange={(e) => setEditMsg(e.target.value)}
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-xl text-slate-800 dark:text-white text-xs font-semibold outline-none focus:border-[#1D4ED8] transition-colors resize-none leading-relaxed font-sans"
                  />
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsEditOpen(false)}
                  className="flex-1 py-3.5 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold text-xs rounded-xl shadow-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-transparent border-solid outline-none"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEditSubmit}
                  className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-100 dark:shadow-none flex items-center justify-center gap-1.5 cursor-pointer border-0 outline-none focus:outline-none"
                >
                  <img src="/whatsapp-logo.webp" alt="WhatsApp" className="w-3.5 h-3.5 object-contain" /> Send & Save
                </button>
              </div>
            </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
