"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, X, Flashlight, Keyboard, ScanLine, AlertCircle } from "lucide-react";
import { useT } from "@/lib/i18n";

const SUPPORTED_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];

export default function BarcodeScannerModal({ open, onClose, onDetected, title }) {
  const { t } = useT();
  const resolvedTitle = title || t("scanBarcodeTitle", "Scan Barcode / QR");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const handledRef = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [detectorSupported, setDetectorSupported] = useState(true);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const emitCode = useCallback(
    (raw) => {
      const clean = String(raw || "").trim();
      if (!clean || handledRef.current) return;
      handledRef.current = true;
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try { navigator.vibrate(45); } catch {}
      }
      stopCamera();
      onDetected?.(clean);
    },
    [onDetected, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      handledRef.current = false;
      setManualCode("");
      setCameraError("");
      return;
    }
    handledRef.current = false;

    let cancelled = false;
    async function start() {
      if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setDetectorSupported(false);
        setCameraError("Camera access is not available in this browser. Type the barcode number below.");
        return;
      }

      const hasDetector = typeof window.BarcodeDetector === "function";
      setDetectorSupported(hasDetector);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);

        const videoTrack = stream.getVideoTracks()[0];
        const caps = typeof videoTrack?.getCapabilities === "function" ? videoTrack.getCapabilities() : {};
        if (caps?.torch) setTorchSupported(true);

        if (!hasDetector) {
          setCameraError("Automatic camera scanning is limited on this browser. Point at the label and type the digits below.");
          return;
        }

        let detector;
        try {
          detector = new window.BarcodeDetector({ formats: SUPPORTED_FORMATS });
        } catch {
          detector = new window.BarcodeDetector();
        }

        let lastScanTs = 0;
        const scanLoop = async (ts) => {
          if (cancelled || handledRef.current) return;
          if (ts - lastScanTs >= 180 && videoRef.current && videoRef.current.readyState >= 2) {
            lastScanTs = ts;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                emitCode(codes[0].rawValue);
                return;
              }
            } catch {
              // skip frame decode error
            }
          }
          rafRef.current = requestAnimationFrame(scanLoop);
        };
        rafRef.current = requestAnimationFrame(scanLoop);
      } catch {
        if (!cancelled) {
          setCameraError("Camera permission blocked or unavailable. Enter the barcode / QR code below.");
        }
      }
    }

    start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, stopCamera, emitCode]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // torch toggle unsupported
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    emitCode(manualCode.trim());
  };

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-0"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1D4ED8] flex items-center justify-center">
              <ScanLine size={17} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{resolvedTitle}</h3>
              <p className="text-[11px] text-slate-500">{t("scanBarcodeSub", "EAN-13, UPC, Code-128, or product QR")}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label="Toggle flashlight"
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer border ${
                  torchOn ? "bg-amber-50 border-amber-300 text-amber-700" : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                <Flashlight size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close", "Close")}
              className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="relative bg-slate-950 aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          {cameraReady && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-64 h-40 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative">
                <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-[#3B82F6] shadow-[0_0_12px_#3B82F6] animate-pulse" />
              </div>
            </div>
          )}
          {!cameraReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 px-6 text-center gap-2">
              <Camera size={28} className="text-slate-400" />
              <p className="text-xs font-medium">
                {detectorSupported ? t("scanOpeningCam", "Opening camera…") : t("scanUseManual", "Use manual barcode entry below")}
              </p>
            </div>
          )}
        </div>

        <div className="p-4 space-y-3">
          {cameraError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Keyboard size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t("scanTypePlaceholder", "Type or paste barcode / SKU")}
                autoFocus={!cameraReady}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F6F8FB] border border-slate-200 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {t("scanFindItem", "Find Item")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
