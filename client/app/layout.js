import "./globals.css";
import BottomNavigation from "@/components/layout/BottomNavigation";
import AppShell from "@/components/layout/AppShell";
import { AuthProvider } from "@/context/AuthContext";

export const metadata = {
  title: "VoiceKhata - Bolke Rakho Hisaab",
  description: "AI-powered voice bookkeeping for Bharat merchants",
  manifest: "/manifest.json",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  themeColor: "#10b981",
  viewport: "minimum-scale=1, initial-scale=1, width=device-width, shrink-to-fit=no, viewport-fit=cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `if(localStorage.getItem('theme')==='dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')};if(localStorage.getItem('voicekhata_sunlight')==='true'){document.documentElement.classList.add('sunlight')}` }} />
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
