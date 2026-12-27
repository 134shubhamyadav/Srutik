"use client";

import { useState } from "react";
import { Download, Smartphone, X, Share } from "lucide-react";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useT } from "@/lib/i18n";

export default function PWAInstallButton({ compact = false, showAlways = false }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useT();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showAlways) return null;
    return (
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        <Smartphone size={14} /> {t("pwaInstalled", "Installed on this device")}
      </div>
    );
  }

  const handleClick = async () => {
    if (isInstallable) await install();
    else setShowGuide(true);
  };

  if (!isInstallable && !isIOS && !showAlways) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? "w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            : "w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
        }
      >
        <Download size={14} />
        {isIOS ? t("pwaInstallIOS", "Install on iPhone / iPad") : t("pwaInstallApp", "Install Srutik App")}
      </button>

      {showGuide && (
        <div
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                {isIOS ? t("pwaInstallIOS", "Install on iPhone / iPad") : t("pwaAddHome", "Add to Home Screen")}
              </h3>
              <button
                onClick={() => setShowGuide(false)}
                aria-label={t("close", "Close")}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Share size={15} className="mt-1 shrink-0 text-[#4285F4]" />
                  <span>Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</span>
                </li>
                <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>3. Tap <strong>Add</strong> to launch Srutik like a native app.</li>
              </ol>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Open your browser menu (three dots or address bar icon) and select <strong>Install App</strong> or <strong>Add to Home Screen</strong> to use Srutik offline.
              </p>
            )}
            <button
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-2.5 text-sm font-bold cursor-pointer"
            >
              {t("pwaGotIt", "Got it")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
