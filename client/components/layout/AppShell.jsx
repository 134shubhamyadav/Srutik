"use client";

import { usePathname } from "next/navigation";
import { shouldShowAppChrome } from "./BottomNavigation";

export default function AppShell({ children }) {
  const pathname = usePathname();
  const hasSidebar = shouldShowAppChrome(pathname);
  const isFullScreenPublic = ["/", "/login"].includes(pathname);

  if (isFullScreenPublic) {
    return (
      <main className="relative min-h-screen w-full max-w-lg sm:max-w-xl md:max-w-2xl lg:max-w-5xl mx-auto">
        {children}
      </main>
    );
  }

  return (
    <main
      className={`relative min-h-screen w-full transition-all ${
        hasSidebar ? "lg:pl-64" : ""
      }`}
    >
      <div
        className={`w-full mx-auto ${
          hasSidebar ? "max-w-5xl" : "max-w-xl"
        }`}
      >
        {children}
      </div>
    </main>
  );
}
