import { initializeApp, getApps } from "firebase/app";
import { getAuth, browserLocalPersistence, setPersistence } from "firebase/auth";

const buildTimeConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

let app = null;
let auth = null;
let runtimeDemoEnabled = null;
let runtimeInitPromise = null;

function initWithConfig(config) {
  if (!config?.apiKey) return null;
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    auth = getAuth(app);
    if (typeof window !== "undefined" && typeof setPersistence === "function") {
      Promise.resolve(setPersistence(auth, browserLocalPersistence)).catch(() => {});
    }
    return auth;
  } catch (err) {
    console.warn("[Firebase] Initialization skipped:", err.message);
    return null;
  }
}

initWithConfig(buildTimeConfig);

export async function getFirebaseAuth() {
  if (auth) return auth;
  if (typeof window === "undefined") return null;

  if (!runtimeInitPromise) {
    runtimeInitPromise = (async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const res = await fetch("/api/firebase-config", { cache: "no-store" });
          if (!res.ok) {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 350));
              continue;
            }
            return null;
          }
          const payload = await res.json();
          if (typeof payload?.data?.demoEnabled === "boolean") {
            runtimeDemoEnabled = payload.data.demoEnabled;
          }
          if (payload?.data?.configured && payload?.data?.config) {
            return initWithConfig(payload.data.config);
          }
          return null;
        } catch {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          return null;
        }
      }
      return null;
    })().finally(() => {
      if (!auth) {
        runtimeInitPromise = null;
      }
    });
  }

  return runtimeInitPromise;
}

export async function isDemoAuthAllowed() {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
    return true;
  }
  if (runtimeDemoEnabled === null && typeof window !== "undefined") {
    await getFirebaseAuth();
  }
  return Boolean(runtimeDemoEnabled);
}

export { auth };

export default app;