import "./globals.css";
import BottomNavigation from "@/components/layout/BottomNavigation";
import AppShell from "@/components/layout/AppShell";
import { AuthProvider } from "@/context/AuthContext";

export const viewport = {
  themeColor: "#1D4ED8",
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  viewportFit: "cover",
};

export const metadata = {
  title: "Srutik - Bolke Rakho Hisaab",
  description: "Voice-first bookkeeping and udhaar ledger for Bharat merchants",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Srutik",
  },
  icons: {
    icon: [
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/pwa-192x192.png",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <script dangerouslySetInnerHTML={{ __html: `document.documentElement.classList.remove('dark');try{localStorage.setItem('theme','light')}catch(e){};if(localStorage.getItem('srutik_sunlight')==='true' || localStorage.getItem('voicekhata_sunlight')==='true'){document.documentElement.classList.add('sunlight')}` }} />
      </head>
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
          <BottomNavigation />
        </AuthProvider>
      </body>
    </html>
  );
}
