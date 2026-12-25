/**
 * firebaseAdmin.js
 *
 * Handles backend Firebase Admin SDK initialization using environment variables
 * or GCP Application Default Credentials only. Never references hardcoded
 * developer service account filenames.
 */

"use strict";

const admin = require("firebase-admin");

let firebaseInitialized = false;

try {
  if (admin.apps.length > 0) {
    firebaseInitialized = true;
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    let parsed;
    try {
      parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } catch {
      parsed = JSON.parse(
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON.replace(/^"|"$/g, "")
      );
    }
    if (parsed.private_key) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
    }
    admin.initializeApp({ credential: admin.credential.cert(parsed) });
    firebaseInitialized = true;
    console.log("[Firebase Admin] Initialized with FIREBASE_SERVICE_ACCOUNT_JSON.");
  } else if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    (process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY_BASE64)
  ) {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY_BASE64
      ? Buffer.from(process.env.FIREBASE_PRIVATE_KEY_BASE64.replace(/\s/g, ""), "base64").toString("utf8")
      : process.env.FIREBASE_PRIVATE_KEY.replace(/^"|"$/g, "").replace(/\\n/g, "\n");

    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID.trim(),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL.trim(),
        privateKey,
      }),
    });
    firebaseInitialized = true;
    console.log("[Firebase Admin] Initialized with individual env credentials.");
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp({ credential: admin.credential.applicationDefault() });
    firebaseInitialized = true;
    console.log("[Firebase Admin] Initialized with application default credentials.");
  } else {
    console.warn(
      "[Firebase Admin] No credentials configured. Auth endpoints will fail closed (HTTP 503) " +
        "until FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY are set."
    );
  }
} catch (err) {
  console.error("[Firebase Admin] Initialization error:", err.message);
  firebaseInitialized = false;
}

module.exports = { admin, firebaseInitialized };
