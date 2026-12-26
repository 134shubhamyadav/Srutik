"use client";

/**
 * WebAuthn platform biometric helper for Owner Desk Unlock.
 * Uses the device's built-in Fingerprint / Face ID / Windows Hello prompt.
 * Falls back cleanly to PIN pad when biometrics are unavailable or cancelled.
 */

function toBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(base64url) {
  const padded = String(base64url).replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function isPlatformBiometricAvailable() {
  if (typeof window === "undefined") return false;
  if (!window.PublicKeyCredential || !navigator.credentials) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerOwnerBiometric(userLabel = "Shop Owner") {
  const available = await isPlatformBiometricAvailable();
  if (!available) {
    throw new Error("Biometric unlock is not available on this device or browser.");
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "Srutik Owner Desk" },
      user: {
        id: userId,
        name: userLabel,
        displayName: userLabel,
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60000,
      attestation: "none",
    },
  });

  if (!credential?.rawId) {
    throw new Error("Biometric setup was cancelled.");
  }
  return toBase64Url(credential.rawId);
}

export async function verifyOwnerBiometric(credentialId) {
  if (!credentialId) {
    throw new Error("No biometric credential enrolled yet.");
  }
  const available = await isPlatformBiometricAvailable();
  if (!available) {
    throw new Error("Biometric unlock is unavailable on this device. Please use your PIN.");
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: fromBase64Url(credentialId),
          type: "public-key",
        },
      ],
      userVerification: "required",
      timeout: 60000,
    },
  });

  return Boolean(assertion?.id);
}
