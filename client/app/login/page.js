"use client";

import { signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";

export default function LoginPage() {
  const handleGoogleLogin = async () => {
    try {
      const firebaseAuth = await getFirebaseAuth();
      if (!firebaseAuth) {
        console.warn("Firebase Auth is not configured. Use the Demo Login on the home screen.");
        return;
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({
        prompt: "select_account"
      });

      const result = await signInWithPopup(firebaseAuth, provider);

      console.log("USER:", result.user);

      alert(`Welcome ${result.user.displayName}`);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen">
      <button
        onClick={handleGoogleLogin}
        className="px-6 py-3 bg-black text-white rounded-xl flex items-center justify-center gap-2.5 cursor-pointer hover:bg-slate-900 transition-colors"
      >
        Continue with Google
      </button>
    </div>
  );
}
