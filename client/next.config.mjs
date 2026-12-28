import withPWAInit from "@ducanh2912/next-pwa";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  swcMinify: true,
  compress: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
    serverComponentsExternalPackages: ["@google/genai"],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: ({ sameOrigin, url: { pathname } }) => sameOrigin && pathname.startsWith("/api/"),
        handler: "NetworkOnly",
        method: "GET",
      },
      {
        urlPattern: ({ request, sameOrigin, url: { pathname } }) =>
          sameOrigin && !pathname.startsWith("/api/") && request.headers.get("RSC") === "1",
        handler: "NetworkOnly",
        method: "GET",
      },
      {
        urlPattern: ({ request, sameOrigin, url: { pathname } }) =>
          sameOrigin && !pathname.startsWith("/api/") && request.mode === "navigate",
        handler: "NetworkFirst",
        method: "GET",
        options: {
          cacheName: "pages",
          networkTimeoutSeconds: 4,
          plugins: [],
        },
      },
    ],
  },
});

export default function config(phase) {
  return withPWA({
    ...nextConfig,
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  });
}
