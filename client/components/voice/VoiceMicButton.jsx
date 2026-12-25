"use client";
import { motion } from "framer-motion";
import { Mic } from "lucide-react";
import FloatingGlow from "../animations/FloatingGlow";
import PulseWave from "../animations/PulseWave";

export default function VoiceMicButton({ onClick, isActive = false }) {
  return (
    <div className="relative w-[70px] h-[70px] flex items-center justify-center z-30">
      {/* Precision ambient backlighting */}
      <FloatingGlow />
      {isActive && <PulseWave />}

      {/* Large user-friendly floating voice assistant button */}
      <motion.button
        whileTap={{ scale: 0.94 }}
        animate={
          isActive
            ? { scale: [1, 1.03, 1] }
            : { scale: [1, 1.01, 1] }
        }
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        onClick={onClick}
        aria-label="Open Srutik AI Voice Assistant"
        title="Ask Srutik AI by voice"
        className="relative z-10 w-[70px] h-[70px] rounded-[22px] bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] shadow-[0_10px_24px_rgba(29,78,216,0.38)] ring-4 ring-white dark:ring-slate-950 flex items-center justify-center cursor-pointer select-none outline-none focus:outline-none focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-800 transition-colors"
      >
        {/* Soft highlight reflection */}
        <div className="absolute inset-0.5 rounded-[20px] bg-white/10 pointer-events-none" />

        <div className="flex items-center justify-center w-full h-full">
          <Mic size={32} strokeWidth={2.2} className="text-white select-none pointer-events-none" />
        </div>
      </motion.button>
    </div>
  );
}
