"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { User, Globe, Bell, Mic, Shield, ChevronRight, Store, Phone, LogOut, Sun, Volume2, Download, Zap, CreditCard, Mail, X, Calculator, History, UserCheck, UserPlus, Trash2, Truck, Package, Sparkles } from "lucide-react";
import { Toggle, FloatingBlobs } from "@/components/ui";
import PWAInstallButton from "@/components/layout/PWAInstallButton";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { downloadCsv } from "@/lib/offlineQueue";
import { SUPPORTED_LANGUAGES, normalizeLangCode } from "@/lib/languages";
import { useT } from "@/lib/i18n";

function SettingSection({ title, children }) {
  return (
    <div className="mb-5">
      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tracking-normal mb-2 px-1">{title}</p>
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {children}
      </div>
    </div>
  );
}

function SettingRow({ icon: Icon, label, value, action, toggle, onToggle, last, color = "bg-blue-50 text-[#1D4ED8] " }) {
  return (
    <motion.div whileTap={action ? { backgroundColor: "rgba(0,0,0,0.02)" } : undefined}
      onClick={action}
      className={`flex items-center gap-3 px-4 py-3.5 ${!last ? "border-b border-slate-50 dark:border-slate-700/30" : ""} ${action ? "cursor-pointer" : ""}`}
    >
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon size={15} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</p>
        {value && <p className="text-xs text-slate-400 dark:text-slate-400 mt-0.5">{value}</p>}
      </div>
      {toggle !== undefined ? (
        <Toggle enabled={toggle} onChange={onToggle} />
      ) : action ? (
        <ChevronRight size={15} className="text-slate-300 dark:text-slate-600" />
      ) : null}
    </motion.div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, completeMerchantOnboarding, logout, activeStaff, switchStaffRole } = useAuth();
  const { t, lang, setLang, langMeta } = useT();
  const langCode = lang;
  const [notifications, setNotifications] = useState(true);
  const [autoReminder, setAutoReminder] = useState(true);
  const [voiceConfirm, setVoiceConfirm] = useState(true);

  // Staff / Munim Counter Desk State
  const [staffList, setStaffList] = useState([]);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("munim");
  const [staffBusy, setStaffBusy] = useState(false);

  // Dynamic Merchant Profile State
  const [profile, setProfile] = useState({
    shopName: "",
    ownerName: "",
    phone: "",
    email: "",
    profilePhoto: "",
    upiId: ""
  });

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editShopName, setEditShopName] = useState("");
  const [editOwnerName, setEditOwnerName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editUpiId, setEditUpiId] = useState("");
  const [editProfilePhoto, setEditProfilePhoto] = useState("");

  // Sunlight Mode State (light mode is default)
  const [sunlightMode, setSunlightMode] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  // Sync settings states with authenticated user profile from backend
  useEffect(() => {
    if (user) {
      setProfile({
        shopName: user.shopName || "",
        ownerName: user.name || "",
        phone: user.phone || "",
        email: user.email || "",
        profilePhoto: user.profilePhoto || "",
        upiId: user.upiId || localStorage.getItem("srutik_upi_id") || localStorage.getItem("voicekhata_upi_id") || ""
      });
    }
  }, [user]);

  useEffect(() => {
    if (authLoading || !user) return;
    apiClient.getStaff().then((r) => {
      if (r?.success && Array.isArray(r.data?.items)) setStaffList(r.data.items);
    }).catch(() => {});
  }, [authLoading, user?.id, user?._id]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!newStaffName.trim()) return;
    setStaffBusy(true);
    try {
      const res = await apiClient.createStaff({ name: newStaffName.trim(), role: newStaffRole });
      if (res?.success && res.data) {
        setStaffList((prev) => [...prev, res.data]);
        setNewStaffName("");
      }
    } finally {
      setStaffBusy(false);
    }
  };

  const handleRemoveStaff = async (id) => {
    try {
      await apiClient.deleteStaff(id);
      setStaffList((prev) => prev.filter((s) => s._id !== id));
    } catch {}
  };

  useEffect(() => {
    // Ensure light mode stays active
    if (typeof window !== 'undefined') {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark-theme');
      localStorage.setItem('theme', 'light');

      const savedConfirm = localStorage.getItem('srutik_voice_confirm') ?? localStorage.getItem('voicekhata_voice_confirm');
      if (savedConfirm !== null) {
        setVoiceConfirm(savedConfirm === 'true');
      }
      setSunlightMode((localStorage.getItem('srutik_sunlight') ?? localStorage.getItem('voicekhata_sunlight')) === 'true');
      const savedTts = localStorage.getItem('srutik_tts') ?? localStorage.getItem('voicekhata_tts');
      if (savedTts !== null) setTtsEnabled(savedTts === 'true');
    }
  }, []);

  const handleSunlightToggle = (val) => {
    setSunlightMode(val);
    if (typeof window !== 'undefined') {
      document.documentElement.classList.toggle('sunlight', val);
      localStorage.setItem('srutik_sunlight', String(val));
    }
  };

  const handleExportBackup = async () => {
    try {
      const res = await apiClient.getCustomers();
      const items = res?.data?.items || [];
      downloadCsv(
        `srutik-backup-${new Date().toISOString().split('T')[0]}.csv`,
        ["Name", "Phone", "Pending (INR)", "Risk"],
        items.map((c) => [c.name, c.phone || "", c.totalOwed || 0, c.riskScore || "low"])
      );
    } catch {
      // ignore if logged out
    }
  };

  const handleLanguageChange = async (code) => {
    const resolvedLanguage = normalizeLangCode(code);
    setLang(resolvedLanguage);

    if (completeMerchantOnboarding && user) {
      try {
        await completeMerchantOnboarding({
          name: profile.ownerName || user.name || "Merchant",
          shopName: profile.shopName || "My Store",
          language: resolvedLanguage,
          businessType: user.businessType || "Kirana"
        });
      } catch (err) {
        console.error("Failed to update language on backend:", err.message);
      }
    }
  };

  const handleSaveProfile = async () => {
    if (!editShopName.trim() || !editOwnerName.trim()) return;
    const resolvedLanguage = normalizeLangCode(langCode);

    const updated = {
      ...profile,
      shopName: editShopName.trim(),
      ownerName: editOwnerName.trim(),
      phone: editPhone.trim(),
      upiId: editUpiId.trim(),
      profilePhoto: editProfilePhoto
    };

    setProfile(updated);
    if (updated.upiId) {
      localStorage.setItem("srutik_upi_id", updated.upiId);
    } else {
      localStorage.removeItem("srutik_upi_id");
    }
    localStorage.removeItem("voicekhata_upi_id");
    setIsEditingProfile(false);

    if (completeMerchantOnboarding && user) {
      try {
        await completeMerchantOnboarding({
          name: updated.ownerName,
          shopName: updated.shopName,
          language: resolvedLanguage,
          phone: updated.phone || undefined,
          email: user.email || undefined,
          profilePhoto: updated.profilePhoto || undefined,
          upiId: updated.upiId || undefined,
          businessType: user.businessType || "Kirana"
        });
      } catch (err) {
        console.error("Failed to update profile on backend:", err.message);
      }
    }
  };

  const activeLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === langCode) || SUPPORTED_LANGUAGES[0];

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] pb-28 lg:pb-12 relative transition-colors duration-200">
      <FloatingBlobs />
      <div className="relative z-10 max-w-3xl mx-auto px-4 pt-8 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-1 font-display">{t("settingsTitle", "Settings")}</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">{t("languageLabel", "Shop Language (12 Indian Languages)")}</p>

        {/* Profile card */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }} 
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-[#1D4ED8] to-blue-800 rounded-2xl p-5 mb-6 relative overflow-hidden shadow-md"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-8 translate-x-8" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0 border border-white/10">
                {profile.profilePhoto ? (
                  <img src={profile.profilePhoto} alt="Profile Photo" className="w-full h-full object-cover" />
                ) : (
                  <Store size={26} className="text-white" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-white font-bold text-base leading-tight truncate">{profile.shopName || "My Store"}</p>
                <p className="text-blue-100 text-xs mt-1 truncate max-w-[200px]">{profile.phone || profile.email || "Tap Edit Info to add contact"}</p>
              </div>
            </div>
            
            <button
              onClick={() => {
                setEditShopName(profile.shopName);
                setEditOwnerName(profile.ownerName);
                setEditPhone(profile.phone);
                setEditUpiId(profile.upiId);
                setEditProfilePhoto(profile.profilePhoto || "");
                setIsEditingProfile(true);
              }}
              className="px-3.5 py-2 bg-white/15 hover:bg-white/25 border border-white/25 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
            >
              {t("edit", "Edit")}
            </button>
          </div>
        </motion.div>

        {/* Staff / Munim Counter Desk Mode */}
        <SettingSection title={t("staffSection", "Staff / Counter Access")}>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {t("counterActive", "Active")}: {activeStaff?.name || "Owner Desk"} ({activeStaff?.role === "munim" ? "Munim Staff" : "Shop Owner"})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Every bill saves who wrote it. Munim staff cannot permanently delete bills.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(staffList.length > 0 ? staffList : [{ _id: "owner", name: "Owner Desk", role: "owner" }]).map((st) => {
                const selected = activeStaff?.name === st.name;
                return (
                  <div
                    key={st._id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      selected
                        ? "bg-blue-50 dark:bg-blue-950/30 border-[#1D4ED8]"
                        : "bg-[#F6F8FB] dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => switchStaffRole({ name: st.name, role: st.role })}
                      className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                    >
                      <UserCheck size={15} className={selected ? "text-[#1D4ED8]" : "text-slate-400"} />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{st.name}</p>
                        <p className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400">{st.role}</p>
                      </div>
                    </button>
                    {st.role !== "owner" && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStaff(st._id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label="Remove staff"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleAddStaff} className="flex flex-wrap gap-2 pt-1">
              <input
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Add staff member name"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#1D4ED8]"
              />
              <select
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <option value="munim">Munim (Staff)</option>
                <option value="owner">Co-Owner</option>
              </select>
              <button
                type="submit"
                disabled={staffBusy || !newStaffName.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <UserPlus size={13} /> {t("save", "Add")}
              </button>
            </form>
          </div>
        </SettingSection>

        {/* Shop info */}
        <SettingSection title={t("profileSection", "Shop Profile")}>
          <SettingRow icon={Store} label="Shop Name" value={profile.shopName || "Not set"} action={() => setIsEditingProfile(true)} color="bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/40 dark:text-blue-400" />
          <SettingRow icon={User} label="Owner Name" value={profile.ownerName || "Not set"} action={() => setIsEditingProfile(true)} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />
          {profile.email && <SettingRow icon={Mail} label="Email" value={profile.email} action={null} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />}
          <SettingRow icon={Phone} label="Mobile Number" value={profile.phone || "Not set"} action={() => setIsEditingProfile(true)} color="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />
          <SettingRow icon={CreditCard} label="UPI ID" value={profile.upiId || "Not set"} action={() => setIsEditingProfile(true)} last color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" />
        </SettingSection>

        {/* Language (12 Indian languages) */}
        <SettingSection title={t("languageLabel", "Shop Language (12 Indian Languages)")}>
          <div className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 font-semibold">
              Voice entry, spoken replies, WhatsApp reminders & Srutik AI all speak this language
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => handleLanguageChange(l.code)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-1 ${
                    langCode === l.code
                      ? "bg-[#1D4ED8] text-white shadow-sm"
                      : "bg-[#F6F8FB] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span>{l.label}</span>
                  <span className={`text-[10px] ${langCode === l.code ? "text-blue-100" : "text-slate-400"}`}>
                    {l.nativeLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </SettingSection>

        {/* Appearance */}
        <SettingSection title={t("preferencesSection", "Preferences")}>
          <SettingRow 
            icon={Sun} 
            label={t("sunlightMode", "Sunlight Mode")} 
            value={t("sunlightModeDesc", "Easier to read in bright outdoor light")}
            toggle={sunlightMode} 
            onToggle={handleSunlightToggle}
            color="bg-blue-50 text-[#1D4ED8]" 
            last 
          />
        </SettingSection>

        {/* Notifications */}
        <SettingSection title={t("alertsSection", "Alerts & Reminders")}>
          <SettingRow icon={Bell} label={t("paymentAlerts", "Payment Alerts")} value={t("paymentAlertsDesc", "Due & collection alerts")} toggle={notifications} onToggle={setNotifications} color="bg-blue-50 text-[#1D4ED8]" />
          <SettingRow icon={Zap} label={t("whatsappReady", "WhatsApp Reminder Ready")} value={t("whatsappReadyDesc", "Quick message templates")} toggle={autoReminder} onToggle={setAutoReminder} color="bg-emerald-50 text-emerald-700" last />
        </SettingSection>

        {/* Voice settings */}
        <SettingSection title={t("voiceSection", "Voice & Speaker")}>
          <SettingRow icon={Mic} label={t("checkBeforeSaving", "Check Before Saving")} value={t("checkBeforeSavingDesc", "Show entry screen before saving")} toggle={voiceConfirm} onToggle={(val) => {
            setVoiceConfirm(val);
            if (typeof window !== 'undefined') {
              localStorage.setItem('srutik_voice_confirm', val.toString());
            }
          }} color="bg-blue-50 text-[#1D4ED8]" />
          <SettingRow icon={Volume2} label={t("voiceOn", "Speak Replies Aloud")} value={t("assistantSubtitle", "Natural Indian voice readback")} toggle={ttsEnabled} onToggle={(val) => {
            setTtsEnabled(val);
            if (typeof window !== 'undefined') {
              localStorage.setItem('srutik_tts', String(val));
            }
          }} color="bg-emerald-50 text-emerald-700" />
          <SettingRow icon={Globe} label={t("speakingLanguage", "Speaking Language")} value={`${activeLangObj.nativeLabel} (${activeLangObj.speechLocale})`} action={() => {}} color="bg-slate-100 text-slate-700" last />
        </SettingSection>

        {/* Shop Tools */}
        <SettingSection title="Shop Tools & Books">
          <SettingRow
            icon={Sparkles}
            label="Srutik AI Assistant"
            value="Ask questions in 12 Indian languages from your khata"
            action={() => router.push("/ai")}
            color="bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/40 dark:text-blue-400"
          />
          <SettingRow
            icon={Truck}
            label={t("navSuppliers", "Suppliers")}
            value="Track wholesaler bills & payments you owe"
            action={() => router.push("/suppliers")}
            color="bg-blue-50 text-[#1D4ED8]"
          />
          <SettingRow
            icon={Package}
            label={t("rateList", "Rate List & Daily Delivery")}
            value="Shop item rates, low stock & daily delivery cards"
            action={() => router.push("/catalog")}
            color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
          />
          <SettingRow
            icon={Calculator}
            label={t("dailyCashDrawer", "Daily Cash Close")}
            value="Match cash drawer, UPI, bank & evening WhatsApp report"
            action={() => router.push("/galla")}
            color="bg-blue-50 text-[#1D4ED8]"
          />
          <SettingRow
            icon={History}
            label="Bill History & Trash"
            value="Restore deleted bills & see edit changes"
            action={() => router.push("/history")}
            color="bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/40 dark:text-blue-400"
            last
          />
        </SettingSection>

        {/* Data & Export */}
        <SettingSection title={t("dataSection", "Backup & Security")}>
          <SettingRow
            icon={Download}
            label="Export Customers (CSV)"
            value="Download spreadsheet backup"
            action={handleExportBackup}
            color="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
            last
          />
        </SettingSection>

        {/* Install App */}
        <SettingSection title="Install Srutik App">
          <div className="p-4 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Install Srutik on your phone or desktop for quick offline-ready counter access.
            </p>
            <PWAInstallButton showAlways />
          </div>
        </SettingSection>


        {/* Logout */}
        <motion.button 
          whileTap={{ scale: 0.97 }}
          onClick={logout}
          className="w-full py-4 bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-950/40 text-red-500 font-bold text-sm rounded-2xl flex items-center justify-center gap-2 mb-4 cursor-pointer outline-none focus:outline-none border-0"
        >
          <LogOut size={16} /> {t("signOut", "Sign Out")}
        </motion.button>

        <p className="text-center text-[10px] text-slate-300 dark:text-slate-600">Srutik • Made with ❤️ for Bharat</p>
      </div>

      {/* Edit Profile Drawer */}
      <AnimatePresence>
        {isEditingProfile && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditingProfile(false)}
              className="fixed inset-0 bg-black/60 z-55"
            />
            <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="pointer-events-auto w-full max-w-lg bg-white dark:bg-slate-800 rounded-t-[32px] sm:rounded-2xl p-6 pb-10 sm:pb-6 shadow-2xl border-t sm:border border-slate-100 dark:border-slate-700/50 max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-6" />
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Edit Shop Details</h3>
                <button 
                  onClick={() => setIsEditingProfile(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-500 cursor-pointer border-0"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-6 font-medium">Update your shop info below.</p>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Shop Name</label>
                  <input
                    type="text"
                    value={editShopName}
                    onChange={(e) => setEditShopName(e.target.value)}
                    placeholder="Enter shop name"
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Owner Name</label>
                  <input
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    placeholder="Enter owner name"
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Mobile Number</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="Enter mobile number"
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">UPI ID</label>
                  <input
                    type="text"
                    value={editUpiId}
                    onChange={(e) => setEditUpiId(e.target.value)}
                    placeholder="merchant@upi"
                    className="w-full px-4 py-3 bg-[#F6F8FB] dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-slate-800 dark:text-white text-sm font-semibold outline-none focus:border-[#1D4ED8] transition-colors"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 tracking-normal block mb-1.5">Shop Photo</label>
                  <div className="flex items-center gap-4 bg-[#F6F8FB] dark:bg-slate-700 p-3 rounded-xl border border-slate-200 dark:border-slate-600">
                    <div className="w-14 h-14 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center overflow-hidden border border-slate-200 dark:border-slate-600 flex-shrink-0">
                      {editProfilePhoto ? (
                        <img src={editProfilePhoto} alt="Profile Preview" className="w-full h-full object-cover" />
                      ) : (
                        <Store size={22} className="text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1">
                      <input
                        type="file"
                        accept="image/*"
                        id="profile-photo-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setEditProfilePhoto(reader.result);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                      <label
                        htmlFor="profile-photo-upload"
                        className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-block"
                      >
                        Choose Photo
                      </label>
                      {editProfilePhoto && (
                        <button
                          type="button"
                          onClick={() => setEditProfilePhoto("")}
                          className="ml-2.5 text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer border-0 bg-transparent outline-none"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsEditingProfile(false)}
                  className="flex-1 py-3.5 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors bg-transparent"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveProfile}
                  className="flex-1 py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center border-0 outline-none"
                >
                  Save Details ✓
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
