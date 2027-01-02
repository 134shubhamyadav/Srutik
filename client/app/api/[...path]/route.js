import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getStore,
  makeId,
  signSessionToken,
  verifySessionToken,
  userPayload,
  seedMerchantData,
  selfHealCustomerBalances,
  selfHealSupplierBalances,
  calculateRisk,
  populateEntry,
  populateReminder,
  buildWhatsAppLink,
  buildReminderMessage,
  generateReceipt,
  getRelativeTimeString,
  isDuplicateEntry,
  parseVoiceTranscript,
  parseVoiceBatchTranscript,
  hashSecret,
  verifySecret,
  generatePassbookToken,
  maskPhone,
  OWNER_UNLOCK_TTL_SECONDS,
  signOwnerUnlockToken,
  verifyOwnerUnlockToken,
} from "@/lib/mockBackend";
import { buildMLOverview } from "@/lib/mlEngine";
import { runSrutikAI } from "@/lib/srutikSlm";
import { enhanceVoiceParseWithAI, enhanceChatReplyWithAI, synthesizeGeminiTtsAudio } from "@/lib/assistantAiServer";
import { toISTDateKey, addDaysIST, resolveEntryTimestamp } from "@/lib/istDate";
import { normalizeIndianPhone10 } from "@/lib/phone";
import { rupeesToPaise, paiseToRupees, isEntryOverdue } from "@/lib/money";
import { findMatchingCustomer } from "@/lib/nameMatcher";
import { scanBillWithAI } from "@/lib/billScannerServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (data, status = 200) => NextResponse.json(data, { status });

const RAW_BACKEND_API_URL = (process.env.BACKEND_API_URL || "")
  .trim()
  .replace(/^["']|["']$/g, "")
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");
const BACKEND_API_URL =
  RAW_BACKEND_API_URL && !/^https?:\/\//i.test(RAW_BACKEND_API_URL)
    ? `https://${RAW_BACKEND_API_URL}`
    : RAW_BACKEND_API_URL;
const IS_PROD = process.env.NODE_ENV === "production";
const DEV_DEMO_ENABLED = !IS_PROD && process.env.DEMO_MODE === "true";

// Simple per-instance sliding-window rate limiter for /api/tts
const ttsBuckets = new Map();
function checkTtsRateLimit(key, limit = 30, windowMs = 60_000) {
  const now = Date.now();
  const list = (ttsBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= limit) return false;
  list.push(now);
  ttsBuckets.set(key, list);
  return true;
}

const ownerLockBuckets = new Map();
function checkOwnerLockRateLimit(key, limit = 8, windowMs = 60_000) {
  const now = Date.now();
  const list = (ownerLockBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= limit) return false;
  list.push(now);
  ownerLockBuckets.set(key, list);
  return true;
}

const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
function resolveBranchScope(request, store, userId, explicitBranch = null) {
  const url = new URL(request.url);
  const raw = explicitBranch !== undefined && explicitBranch !== null
    ? explicitBranch
    : url.searchParams.get("branchId") ?? request.headers.get("x-branch-id") ?? "all";
  const clean = typeof raw === "string" ? raw.trim() : String(raw || "").trim();
  if (!clean || clean === "all") return { branch: "all", error: null };
  if (clean === "main") return { branch: "main", error: null };
  const found = store.branches.find((b) => b._id === clean && b.userId === userId && b.isActive !== false);
  if (!found) {
    return {
      branch: null,
      error: json({ success: false, message: "Branch not found or access denied." }, 404),
    };
  }
  return { branch: found._id, error: null };
}
function matchBranch(doc, activeBranch) {
  if (!activeBranch || activeBranch === "all") return true;
  if (activeBranch === "main") return !doc.branchId;
  return doc.branchId === activeBranch;
}
function branchIdForCreate(branch) {
  return branch === "all" || branch === "main" ? null : branch;
}

const sharedWarmups = new Map();

async function waitForUpstreamReadyShared(healthUrl, callerDeadlineMs) {
  let state = sharedWarmups.get(healthUrl);
  if (!state) {
    state = { deadlineMs: callerDeadlineMs, promise: null };
    state.promise = (async () => {
      let probe = 0;
      while (state.deadlineMs - Date.now() > 2_500) {
        probe += 1;
        const probeTimeoutMs = Math.min(8_000, Math.max(2_000, state.deadlineMs - Date.now() - 2_000));
        try {
          const res = await fetch(healthUrl, {
            method: "GET",
            cache: "no-store",
            redirect: "manual",
            signal: AbortSignal.timeout(probeTimeoutMs),
          });
          // Drain body cleanly to free socket
          await res.arrayBuffer().catch(() => null);
          if (res.status < 500) {
            return true;
          }
        } catch {
          // Upstream still waking up or unreachable; continue polling within budget
        }
        const remaining = state.deadlineMs - Date.now() - 2_500;
        if (remaining <= 500) break;
        const sleepMs = Math.min(remaining, 1_500 + Math.min(probe, 4) * 500);
        await new Promise((r) => setTimeout(r, sleepMs));
      }
      return false;
    })().finally(() => {
      if (sharedWarmups.get(healthUrl) === state) {
        sharedWarmups.delete(healthUrl);
      }
    });
    sharedWarmups.set(healthUrl, state);
  } else if (callerDeadlineMs > state.deadlineMs) {
    state.deadlineMs = callerDeadlineMs;
  }

  const callerWaitBudgetMs = Math.max(0, callerDeadlineMs - Date.now() - 2_500);
  if (callerWaitBudgetMs <= 0) return false;

  let timer = null;
  try {
    return await Promise.race([
      state.promise,
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), callerWaitBudgetMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function proxyToCanonicalBackend(request, segments) {
  const url = new URL(request.url);
  const routePath = segments.join("/");
  const targetUrl = `${BACKEND_API_URL}/api/${routePath}${url.search}`;
  const healthUrl = `${BACKEND_API_URL}/api/health`;

  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
  } catch {
    return json({ success: false, message: "Invalid BACKEND_API_URL configuration." }, 502);
  }

  if (parsedTarget.origin === url.origin) {
    return json(
      {
        success: false,
        message: "BACKEND_API_URL points to the frontend domain instead of the Express API server.",
      },
      502
    );
  }

  const headers = new Headers();
  const forwardHeaders = [
    "authorization",
    "content-type",
    "idempotency-key",
    "x-requested-with",
    "x-branch-id",
    "x-owner-unlock-token",
    "cookie",
    "accept",
  ];
  for (const h of forwardHeaders) {
    const val = request.headers.get(h);
    if (val) headers.set(h, val);
  }
  const method = request.method.toUpperCase();
  const bodyBuffer = method !== "GET" && method !== "HEAD" ? await request.arrayBuffer() : null;

  const isVoiceParse =
    method === "POST" && (routePath === "voice/parse" || routePath === "voice/parse-batch");
  const isChatAi = method === "POST" && (routePath === "ai/chat" || routePath === "slm/chat");
  const isStatelessAiPost =
    method === "POST" && (routePath === "bills/scan" || isVoiceParse || isChatAi);
  const isBillScan = routePath === "bills/scan" && method === "POST";

  const canRetry =
    method === "GET" ||
    method === "HEAD" ||
    isStatelessAiPost ||
    routePath === "auth/verify-token" ||
    routePath === "auth/complete-onboarding" ||
    routePath === "auth/owner-lock/verify" ||
    headers.has("idempotency-key");
  const isHealthCheck = routePath === "health";
  const isFastBootCheck = routePath === "auth/me";
  const maxAttempts = canRetry
    ? isHealthCheck
      ? 2
      : isFastBootCheck
      ? 4
      : isVoiceParse || isChatAi || isBillScan
      ? 2
      : routePath === "auth/verify-token"
      ? 8
      : 12
    : 1;
  // Keep total retry window bounded so cold starts recover smoothly without multi-minute hangs.
  const budgetMs = isHealthCheck
    ? 8_000
    : isFastBootCheck
    ? 14_000
    : isVoiceParse
    ? 12_000
    : isChatAi
    ? 15_000
    : isBillScan
    ? 45_000
    : routePath === "auth/verify-token"
    ? 48_000
    : 54_000;
  const deadlineMs = Date.now() + budgetMs;

  const hasLocalBillScanProvider = Boolean(
    process.env.GEMINI_API_KEY ||
      process.env.GROQ_API_KEY ||
      process.env.OPENROUTER_API_KEY
  );

  const tryAuthenticatedLocalBillScanFallback = async () => {
    if (!isBillScan || !bodyBuffer || !hasLocalBillScanProvider) return null;
    if (!getDecodedAuth(request)) return null;
    try {
      const payload = JSON.parse(Buffer.from(bodyBuffer).toString("utf8"));
      const result = await scanBillWithAI({
        imageBase64: payload?.imageBase64 || null,
        mimeType: payload?.mimeType || "image/jpeg",
        rawText: payload?.rawText || "",
      });
      return json({ success: true, data: result });
    } catch (fallbackErr) {
      if (fallbackErr?.status && fallbackErr.status < 500) {
        return json(
          { success: false, message: fallbackErr.message || "Could not read the bill photo." },
          fallbackErr.status
        );
      }
      return null;
    }
  };

  const tryAuthenticatedLocalVoiceFallback = async () => {
    if (!isVoiceParse || !bodyBuffer) return null;
    const authCtx = getDecodedAuth(request);
    if (!authCtx) return null;
    try {
      const payload = JSON.parse(Buffer.from(bodyBuffer).toString("utf8"));
      const cleanText = String(payload?.text || "").trim();
      if (!cleanText) return null;
      if (routePath === "voice/parse") {
        const parsedData = await enhanceVoiceParseWithAI(cleanText, authCtx.id);
        return json({ success: true, data: parsedData });
      }
      const parts = cleanText
        .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
      if (parts.length <= 1) {
        const single = await enhanceVoiceParseWithAI(cleanText, authCtx.id);
        if (single?.isMultiEntry && Array.isArray(single.items) && single.items.length > 1) {
          return json({
            success: true,
            data: {
              isBatch: true,
              items: single.items,
              netRemaining: single.netRemaining ?? null,
              netSummary: single.netSummary ?? null,
            },
          });
        }
        return json({ success: true, data: { isBatch: false, items: [single] } });
      }
      const wholeParsed = parseVoiceTranscript(cleanText, authCtx.id);
      if (
        wholeParsed?.isMultiEntry &&
        Array.isArray(wholeParsed.items) &&
        wholeParsed.items.length >= 2 &&
        (wholeParsed.netRemaining !== null || wholeParsed.netSummary)
      ) {
        const aiWhole = await enhanceVoiceParseWithAI(cleanText, authCtx.id);
        if (aiWhole?.isMultiEntry && Array.isArray(aiWhole.items) && aiWhole.items.length >= 2) {
          return json({
            success: true,
            data: {
              isBatch: true,
              items: aiWhole.items,
              netRemaining: aiWhole.netRemaining ?? wholeParsed.netRemaining ?? null,
              netSummary: aiWhole.netSummary ?? wholeParsed.netSummary ?? null,
            },
          });
        }
        return json({
          success: true,
          data: {
            isBatch: true,
            items: wholeParsed.items,
            netRemaining: wholeParsed.netRemaining ?? null,
            netSummary: wholeParsed.netSummary ?? null,
          },
        });
      }
      const rawItems = await Promise.all(
        parts.slice(0, 10).map(async (seg) => ({
          seg,
          item: await enhanceVoiceParseWithAI(seg, authCtx.id),
        }))
      );
      let lastCustomer = null;
      const items = rawItems.map(({ seg, item }) => {
        const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item?.type);
        const isCashbook = validType && (item.type === "cashbook_in" || item.type === "cashbook_out");
        const resolvedName = isCashbook ? null : String(item?.customerName || "").trim() || lastCustomer || null;
        if (String(item?.customerName || "").trim() && !isCashbook) {
          lastCustomer = String(item.customerName).trim();
        }
        const missingAmount = !(Number(item?.amount || 0) > 0);
        const missingType = !validType;
        const missingCustomer =
          !missingType &&
          (item.type === "credit" || item.type === "payment") &&
          !resolvedName;
        return {
          ...item,
          customerName: resolvedName,
          raw: item?.raw || seg,
          needsClarification: Boolean(missingAmount || missingType || missingCustomer),
        };
      });
      return json({ success: true, data: { isBatch: items.length > 1, items } });
    } catch {
      return null;
    }
  };

  const wakingFallbackResponse = async () => {
    const localVoice = await tryAuthenticatedLocalVoiceFallback();
    if (localVoice) return localVoice;
    const localFallback = await tryAuthenticatedLocalBillScanFallback();
    if (localFallback) return localFallback;
    return json(
      {
        success: false,
        code: isBillScan ? "BILL_SCAN_TIMEOUT" : "UPSTREAM_WAKING",
        message: isBillScan
          ? "Bill scan timed out. Please try a clearer photo or paste text below."
          : "Backend server is waking up after idle sleep. Please wait a few seconds and try again.",
      },
      isBillScan ? 504 : 503
    );
  };

  // If another concurrent request already detected a sleeping backend, wait on the shared wakeup probe first.
  if (canRetry && routePath !== "health" && sharedWarmups.has(healthUrl)) {
    const preWarmed = await waitForUpstreamReadyShared(healthUrl, deadlineMs);
    if (!preWarmed && deadlineMs - Date.now() <= 2_500) {
      return wakingFallbackResponse();
    }
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 1_000) {
      return wakingFallbackResponse();
    }
    const maxAttemptCapMs =
      isHealthCheck || isFastBootCheck
        ? 8_000
        : isVoiceParse
        ? 6_500
        : isChatAi
        ? 8_000
        : isBillScan
        ? 22_000
        : routePath === "auth/verify-token"
        ? 14_000
        : canRetry
        ? attempt === 1
          ? 12_000
          : 20_000
        : 52_000;
    const perAttemptTimeoutMs = Math.min(maxAttemptCapMs, Math.max(2_500, remainingMs));

    try {
      const init = {
        method,
        headers,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(perAttemptTimeoutMs),
      };
      if (bodyBuffer) {
        init.body = bodyBuffer.slice(0);
      }

      const upstream = await fetch(targetUrl, init);
      const upstreamContentType = (upstream.headers.get("content-type") || "").toLowerCase();
      const isJsonUpstreamError = upstreamContentType.includes("application/json");
      const shouldRetryColdStart =
        [502, 503, 504].includes(upstream.status) &&
        attempt < maxAttempts &&
        deadlineMs - Date.now() > 3_500 &&
        !(isBillScan && isJsonUpstreamError);

      if (shouldRetryColdStart) {
        await upstream.arrayBuffer().catch(() => null);
        if (routePath !== "health") {
          if (!sharedWarmups.has(healthUrl)) {
            const jitterMs = Math.min(400, Math.max(0, deadlineMs - Date.now() - 3_500));
            if (jitterMs > 0) await new Promise((r) => setTimeout(r, jitterMs));
          }
          const ready = await waitForUpstreamReadyShared(healthUrl, deadlineMs);
          if (!ready && deadlineMs - Date.now() <= 2_500) {
            return wakingFallbackResponse();
          }
        } else {
          const waitMs = Math.min(2_500, 1_000 + (attempt - 1) * 500, Math.max(0, deadlineMs - Date.now() - 3_500));
          if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
        }
        continue;
      }

      if ([502, 503, 504].includes(upstream.status) && isVoiceParse) {
        const localVoice = await tryAuthenticatedLocalVoiceFallback();
        if (localVoice) {
          await upstream.arrayBuffer().catch(() => null);
          return localVoice;
        }
      }

      if ([502, 503, 504].includes(upstream.status) && isBillScan) {
        const localFallback = await tryAuthenticatedLocalBillScanFallback();
        if (localFallback) {
          await upstream.arrayBuffer().catch(() => null);
          return localFallback;
        }
      }

      const isNullBodyStatus = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
      const body = isNullBodyStatus ? null : await upstream.arrayBuffer();
      const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
      if (upstream.status >= 500 && !contentType.includes("application/json")) {
        return json(
          {
            success: false,
            code: "UPSTREAM_WAKING",
            message: `Backend server is temporarily unavailable (HTTP ${upstream.status}). Please check that the API service is running and try again.`,
          },
          upstream.status
        );
      }

      const resHeaders = new Headers();
      for (const h of ["content-type", "cache-control", "x-request-id"]) {
        const val = upstream.headers.get(h);
        if (val) resHeaders.set(h, val);
      }
      if (typeof upstream.headers.getSetCookie === "function") {
        for (const cookieVal of upstream.headers.getSetCookie()) {
          resHeaders.append("set-cookie", cookieVal);
        }
      } else {
        const setCookie = upstream.headers.get("set-cookie");
        if (setCookie) resHeaders.set("set-cookie", setCookie);
      }
      return new Response(body, { status: upstream.status, headers: resHeaders });
    } catch (err) {
      if (attempt < maxAttempts && deadlineMs - Date.now() > 3_500) {
        if (routePath !== "health") {
          if (!sharedWarmups.has(healthUrl)) {
            const jitterMs = Math.min(400, Math.max(0, deadlineMs - Date.now() - 3_500));
            if (jitterMs > 0) await new Promise((r) => setTimeout(r, jitterMs));
          }
          const ready = await waitForUpstreamReadyShared(healthUrl, deadlineMs);
          if (!ready && deadlineMs - Date.now() <= 2_500) {
            return wakingFallbackResponse();
          }
        } else {
          const waitMs = Math.min(2_500, 1_000 + (attempt - 1) * 500, Math.max(0, deadlineMs - Date.now() - 3_500));
          if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
        }
        continue;
      }
      const localVoice = await tryAuthenticatedLocalVoiceFallback();
      if (localVoice) return localVoice;
      const localFallback = await tryAuthenticatedLocalBillScanFallback();
      if (localFallback) return localFallback;
      const message =
        err?.name === "TimeoutError" || err?.name === "AbortError"
          ? "Backend server timed out while starting up. Please try again in a few seconds."
          : "Backend API is temporarily unreachable. Please try again shortly.";
      return json({ success: false, code: "UPSTREAM_UNREACHABLE", message }, 502);
    }
  }
}

function getBearerToken(request) {
  const authHeader = request.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) return authHeader.slice(7).trim();
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)srutik_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getDecodedAuth(request) {
  const token = getBearerToken(request);
  if (!token) return null;
  const decoded = verifySessionToken(token);
  if (!decoded?.id) return null;
  return decoded;
}

function getActorFromAuth(decoded) {
  return {
    name: decoded?.actorName || (decoded?.role === "munim" ? "Counter Staff" : "Owner Desk"),
    role: decoded?.role === "munim" ? "munim" : "owner",
    staffId: decoded?.staffId || null,
  };
}

function buildTokenForUser(user, actorOverrides = {}) {
  return signSessionToken({
    id: user._id,
    firebaseUid: user.firebaseUid,
    name: user.name || null,
    email: user.email || null,
    phone: user.phone || null,
    shopName: user.shopName || null,
    businessType: user.businessType || null,
    businessCategory: user.businessCategory || null,
    businessSubcategory: user.businessSubcategory || null,
    language: user.language || "en",
    upiId: user.upiId || null,
    role: actorOverrides.role || "owner",
    staffId: actorOverrides.staffId || null,
    actorName: actorOverrides.actorName || "Owner Desk",
    onboardingIncomplete: Boolean(user.onboardingIncomplete),
  });
}

function getAuthContext(request) {
  const decoded = getDecodedAuth(request);
  if (!decoded) return null;
  const store = getStore();
  let user = store.users.find((u) => u._id === decoded.id);
  if (!user) {
    if (IS_PROD) return null;
    // Rehydrate verified JWT user cleanly if the dev in-memory store restarted
    const isDemoUid = typeof decoded.firebaseUid === "string" && decoded.firebaseUid.startsWith("demo-uid-");
    user = {
      _id: decoded.id,
      firebaseUid: decoded.firebaseUid || `uid-${decoded.id}`,
      name: decoded.name || (isDemoUid ? "Demo Merchant" : "Merchant"),
      email: decoded.email || null,
      phone: decoded.phone || null,
      shopName: decoded.shopName || null,
      businessType: decoded.businessType || null,
      businessCategory: decoded.businessCategory || null,
      businessSubcategory: decoded.businessSubcategory || null,
      language: decoded.language || "en",
      profilePhoto: null,
      upiId: decoded.upiId || null,
      ownerPinHash: null,
      onboardingIncomplete: Boolean(decoded.onboardingIncomplete),
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    seedMerchantData(user._id);
  }
  return { user, decoded, actor: getActorFromAuth(decoded) };
}

function getAuthUser(request) {
  const ctx = getAuthContext(request);
  return ctx ? ctx.user : null;
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

const TTS_LANG_MAP = {
  en: "en-IN",
  hi: "hi",
  mr: "mr",
  gu: "gu",
  bn: "bn",
  te: "te",
  ta: "ta",
  kn: "kn",
  pa: "pa",
  ml: "ml",
  bho: "hi",
  or: "or",
};

function chunkTtsText(text, maxLen = 175) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    if (!s) continue;
    if ((current + " " + s).trim().length <= maxLen) {
      current = (current + " " + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        const words = s.split(" ");
        let part = "";
        for (const w of words) {
          if ((part + " " + w).trim().length <= maxLen) {
            part = (part + " " + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w.slice(0, maxLen);
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 6);
}

async function handle(request, { params }) {
  const segments = params?.path || [];
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  // ── GET/POST /api/tts (Natural 12-Language Indian Voice Stream) ────────
  if (segments.length === 1 && segments[0] === "tts" && (method === "GET" || method === "POST")) {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkTtsRateLimit(ip, 30, 60_000)) {
      return json({ success: false, message: "Rate limit exceeded for TTS." }, 429);
    }
    let text = url.searchParams.get("text") || "";
    let lang = url.searchParams.get("lang") || "en";
    if (method === "POST") {
      const body = await readBody(request);
      text = body.text || text;
      lang = body.lang || body.language || lang;
    }
    const cleanText = String(text || "").trim().slice(0, 600);
    if (!cleanText) {
      return json({ success: false, message: "text is required for TTS." }, 400);
    }
    const tl = TTS_LANG_MAP[String(lang).toLowerCase()] || "en-IN";
    const chunks = chunkTtsText(cleanText, 175);
    try {
      const buffers = await Promise.all(
        chunks.map(async (chunk) => {
          const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunk)}`;
          const res = await fetch(ttsUrl, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
            signal: AbortSignal.timeout(4_000),
          });
          if (!res.ok) throw new Error(`TTS upstream ${res.status}`);
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (ct && !ct.includes("audio") && !ct.includes("octet-stream")) {
            throw new Error(`Invalid TTS content-type: ${ct}`);
          }
          const arr = await res.arrayBuffer();
          if (!arr || arr.byteLength < 256) {
            throw new Error("Empty TTS upstream audio");
          }
          return Buffer.from(arr);
        })
      );
      const merged = Buffer.concat(buffers);
      return new Response(merged, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Length": String(merged.byteLength),
          "Cache-Control": "public, max-age=3600",
        },
      });
    } catch (err) {
      const geminiAudio = await synthesizeGeminiTtsAudio(cleanText, lang).catch(() => null);
      if (geminiAudio?.buffer?.byteLength > 256) {
        return new Response(geminiAudio.buffer, {
          status: 200,
          headers: {
            "Content-Type": geminiAudio.mimeType || "audio/wav",
            "Content-Length": String(geminiAudio.buffer.byteLength),
            "Cache-Control": "public, max-age=3600",
          },
        });
      }
      return json({ success: false, message: err.message || "TTS unavailable" }, 502);
    }
  }

  // ── GET /api/firebase-config (Public Firebase Web App Config at Runtime) ──
  if (segments.length === 1 && segments[0] === "firebase-config" && method === "GET") {
    const config = {
      apiKey: (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || "").trim(),
      authDomain: (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || "").trim(),
      projectId: (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || "").trim(),
      storageBucket: (process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || "").trim(),
      messagingSenderId: (process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || "").trim(),
      appId: (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || "").trim(),
      measurementId: (process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || process.env.FIREBASE_MEASUREMENT_ID || "").trim(),
    };
    const configured = Boolean(config.apiKey && config.authDomain && config.projectId);
    const demoEnabled = !IS_PROD && process.env.DEMO_MODE === "true";
    return NextResponse.json(
      {
        success: true,
        data: {
          configured,
          config: configured ? config : null,
          demoEnabled,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // Proxy all API traffic to canonical Express backend when configured
  if (BACKEND_API_URL) {
    return proxyToCanonicalBackend(request, segments);
  }

  // Fail closed in production when canonical backend is not configured
  if (IS_PROD) {
    if (segments.length === 1 && segments[0] === "health" && method === "GET") {
      return json({ success: false, data: { status: "degraded", reason: "BACKEND_API_URL not configured" } }, 503);
    }
    return json(
      { success: false, message: "Backend API is not configured. Set BACKEND_API_URL to the canonical Srutik server." },
      503
    );
  }

  const store = getStore();

  // ── GET /api/health ────────────────────────────────────────────────────
  if (segments.length === 1 && segments[0] === "health" && method === "GET") {
    return json({ success: true, data: { status: "ok", mode: "dev-inmemory" } });
  }

  // ── Public Customer Live Passbook (no auth required) ────────────────────
  if (segments[0] === "passbook" && segments[1] && method === "GET") {
    const token = segments[1];
    const cust = store.customers.find(
      (c) => c.passbookToken === token && c.isActive !== false && !c.passbookRevoked
    );
    if (!cust) {
      return json({ success: false, message: "Passbook link not found or revoked." }, 404);
    }
    if (cust.passbookExpiresAt && new Date(cust.passbookExpiresAt).getTime() < Date.now()) {
      return json({ success: false, message: "Passbook link has expired." }, 410);
    }
    cust.totalOwed = selfHealCustomerBalances(cust._id);
    const owner = store.users.find((u) => u._id === cust.userId);
    const tx = store.entries
      .filter((e) => e.customerId === cust._id && !e.deletedAt)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((e) => ({
        _id: e._id,
        type: e.type,
        amount: e.amount,
        remainingAmount: e.remainingAmount ?? 0,
        status: e.status,
        paymentMode: e.paymentMode || null,
        note: e.note || null,
        dueDate: e.dueDate || null,
        createdAt: e.createdAt,
      }));
    const upiId = owner?.upiId || null;
    const shopName = owner?.shopName || "Srutik Store";
    const upiPayLink =
      upiId && cust.totalOwed > 0
        ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}&am=${cust.totalOwed}&cu=INR&tn=${encodeURIComponent(`Khata settlement for ${cust.name}`)}`
        : null;
    return json({
      success: true,
      data: {
        customer: {
          _id: cust._id,
          name: cust.name,
          phoneMasked: maskPhone(cust.phone),
          totalOwed: cust.totalOwed,
          advanceBalance: cust.advanceBalance || 0,
          creditLimit: cust.creditLimit || 10000,
          promiseDate: cust.promiseDate || null,
          promiseNote: cust.promiseNote || null,
        },
        shop: {
          shopName,
          ownerName: owner?.name || "Merchant",
          upiId,
        },
        entries: tx,
        upiPayLink,
      },
    });
  }

  // ── /api/auth/* ────────────────────────────────────────────────────────
  if (segments[0] === "auth") {
    if (segments[1] === "logout" && method === "POST") {
      const res = json({ success: true, message: "Signed out." });
      res.cookies.set("srutik_session", "", {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        partitioned: IS_PROD ? true : undefined,
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    if (segments[1] === "verify-token" && method === "POST") {
      const { idToken } = await readBody(request);
      if (!idToken || typeof idToken !== "string") {
        return json({ success: false, message: "idToken is required." }, 400);
      }

      const isDemo = idToken.startsWith("demo-");
      let uid = null;
      let email = null;
      let phone = null;
      let name = "Merchant";
      let profilePhoto = null;

      if (isDemo) {
        if (IS_PROD || !DEV_DEMO_ENABLED) {
          return json({ success: false, message: "Demo login is disabled in production." }, 403);
        }
        name = "Demo Merchant";
        if (idToken.includes("@")) {
          email = idToken.replace("demo-", "").toLowerCase().trim();
          uid = `demo-uid-${email}`;
        } else {
          phone = normalizeIndianPhone10(idToken.replace("demo-", ""));
          uid = `demo-uid-${phone || idToken.slice(5)}`;
        }
      } else {
        const projectId = (
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
          process.env.FIREBASE_PROJECT_ID ||
          ""
        ).trim();
        const jwtParts = idToken.split(".");
        if (jwtParts.length !== 3 || !projectId) {
          return json(
            { success: false, message: "Firebase Admin token verification requires BACKEND_API_URL." },
            401
          );
        }
        try {
          const decodeB64Url = (s) => {
            const norm = s.replace(/-/g, "+").replace(/_/g, "/");
            return Buffer.from(norm + "=".repeat((4 - (norm.length % 4)) % 4), "base64");
          };
          const header = JSON.parse(decodeB64Url(jwtParts[0]).toString("utf8"));
          const claims = JSON.parse(decodeB64Url(jwtParts[1]).toString("utf8"));
          const nowSec = Math.floor(Date.now() / 1000);
          if (
            header?.alg !== "RS256" ||
            !header?.kid ||
            claims?.aud !== projectId ||
            claims?.iss !== `https://securetoken.google.com/${projectId}` ||
            !claims?.sub ||
            typeof claims.exp !== "number" ||
            claims.exp <= nowSec
          ) {
            return json({ success: false, message: "Invalid or expired Firebase token." }, 401);
          }

          if (!globalThis.__srutikGoogleCertsCache || globalThis.__srutikGoogleCertsCache.expiresAt <= Date.now()) {
            const certRes = await fetch(
              "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
              { cache: "no-store", signal: AbortSignal.timeout(5_000) }
            );
            if (!certRes.ok) {
              throw new Error(`Google cert fetch HTTP ${certRes.status}`);
            }
            const certs = await certRes.json();
            globalThis.__srutikGoogleCertsCache = {
              certs,
              expiresAt: Date.now() + 60 * 60 * 1000,
            };
          }
          const certPem = globalThis.__srutikGoogleCertsCache.certs?.[header.kid];
          if (!certPem) {
            return json({ success: false, message: "Unrecognized Firebase signing key." }, 401);
          }
          const verifier = crypto.createVerify("RSA-SHA256");
          verifier.update(`${jwtParts[0]}.${jwtParts[1]}`);
          verifier.end();
          const sigOk = verifier.verify(certPem, decodeB64Url(jwtParts[2]));
          if (!sigOk) {
            return json({ success: false, message: "Invalid Firebase token signature." }, 401);
          }

          uid = String(claims.sub);
          email = claims.email ? String(claims.email).toLowerCase().trim() : null;
          phone = claims.phone_number ? normalizeIndianPhone10(claims.phone_number) || String(claims.phone_number) : null;
          name = claims.name ? String(claims.name).trim() : "Merchant";
          profilePhoto = claims.picture ? String(claims.picture) : null;
        } catch (verifyErr) {
          if (/fetch|timeout|HTTP 5/i.test(String(verifyErr?.message || ""))) {
            return json(
              { success: false, code: "UPSTREAM_WAKING", message: "Could not verify sign-in right now. Please try again." },
              503
            );
          }
          return json({ success: false, message: "Authentication failed. Please sign in again." }, 401);
        }
      }

      let user = store.users.find(
        (u) => u.firebaseUid === uid || (email && u.email === email) || (phone && u.phone === phone)
      );
      let isNewUser = false;

      if (!user) {
        isNewUser = true;
        user = {
          _id: makeId(),
          firebaseUid: uid,
          name,
          email,
          phone,
          shopName: isDemo ? "Srutik Store" : null,
          businessType: "Kirana",
          businessCategory: "grocery_food",
          businessSubcategory: "kirana",
          language: "en",
          profilePhoto,
          upiId: null,
          ownerPinHash: null,
          onboardingIncomplete: !isDemo,
          createdAt: new Date().toISOString(),
        };
        store.users.push(user);
        if (isDemo) seedMerchantData(user._id);
      }

      const token = buildTokenForUser(user);
      const setSessionCookie = (resObj, jwtToken) => {
        resObj.cookies.set("srutik_session", jwtToken, {
          httpOnly: true,
          secure: IS_PROD,
          sameSite: IS_PROD ? "none" : "lax",
          partitioned: IS_PROD ? true : undefined,
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        });
        return resObj;
      };
      const res = json({ success: true, data: { token, user: userPayload(user), isNewUser } });
      return setSessionCookie(res, token);
    }

    const auth = getAuthContext(request);
    if (!auth) return json({ success: false, message: "Access denied: invalid or missing token." }, 401);
    const { user, actor } = auth;

    if (segments[1] === "me" && method === "GET") {
      return json({
        success: true,
        data: {
          user: {
            ...userPayload(user),
            role: actor.role,
            activeStaffName: actor.name,
          },
        },
      });
    }

    if (segments[1] === "switch-actor" && method === "POST") {
      if (!checkOwnerLockRateLimit(`switch:${user._id}`, 10, 60_000)) {
        return json({ success: false, message: "Too many PIN attempts. Please wait a minute." }, 429);
      }
      const { staffId, role, pin } = await readBody(request);
      const cookieOpts = {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        partitioned: IS_PROD ? true : undefined,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      };
      if (role === "owner" || !staffId) {
        if (user.ownerPinHash && !verifySecret(pin || "", user.ownerPinHash)) {
          return json({ success: false, message: "Invalid owner PIN." }, 403);
        }
        const token = buildTokenForUser(user, { role: "owner", staffId: null, actorName: "Owner Desk" });
        const res = json({ success: true, data: { token, actor: { name: "Owner Desk", role: "owner" } } });
        res.cookies.set("srutik_session", token, cookieOpts);
        return res;
      }
      const member = store.staffMembers.find((s) => s._id === staffId && s.userId === user._id && s.active !== false);
      if (!member) return json({ success: false, message: "Staff member not found." }, 404);
      if (member.pinHash && !verifySecret(pin || "", member.pinHash)) {
        return json({ success: false, message: "Invalid staff PIN." }, 403);
      }
      const nextActor = { name: member.name, role: member.role === "owner" ? "owner" : "munim", staffId: member._id };
      const token = buildTokenForUser(user, {
        role: nextActor.role,
        staffId: member._id,
        actorName: member.name,
      });
      const res = json({ success: true, data: { token, actor: nextActor } });
      res.cookies.set("srutik_session", token, cookieOpts);
      return res;
    }

    if (segments[1] === "complete-onboarding" && method === "POST") {
      const body = await readBody(request);
      const isOwner = actor.role !== "munim";
      const touchingIdentity =
        body.shopName !== undefined ||
        body.businessType !== undefined ||
        body.businessCategory !== undefined ||
        body.businessSubcategory !== undefined ||
        body.phone !== undefined ||
        body.email !== undefined ||
        body.upiId !== undefined ||
        body.profilePhoto !== undefined ||
        body.ownerPin !== undefined;
      if (!isOwner && touchingIdentity) {
        return json({ success: false, message: "Only the shop owner can update business identity, UPI, or Owner PIN." }, 403);
      }
      if (body.name !== undefined && isOwner) user.name = body.name ? String(body.name).trim() : null;
      if (body.shopName !== undefined) user.shopName = body.shopName ? String(body.shopName).trim() : null;
      if (body.language !== undefined) {
        const validLangs = ["en", "hi", "mr", "gu", "bn", "te", "ta", "kn", "pa", "ml", "bho", "or"];
        if (validLangs.includes(body.language)) user.language = body.language;
      }
      if (body.businessType !== undefined) user.businessType = body.businessType ? String(body.businessType).trim().slice(0, 60) : null;
      if (body.businessCategory !== undefined) {
        user.businessCategory = body.businessCategory ? String(body.businessCategory).trim().slice(0, 60) : null;
      }
      if (body.businessSubcategory !== undefined) {
        user.businessSubcategory = body.businessSubcategory ? String(body.businessSubcategory).trim().slice(0, 80) : null;
      }
      if (body.phone !== undefined) user.phone = body.phone ? normalizeIndianPhone10(body.phone) || String(body.phone).trim() : null;
      if (body.email !== undefined && !user.email && body.email) {
        const cleanEmail = String(body.email).toLowerCase().trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return json({ success: false, message: "Enter a valid email address." }, 400);
        }
        user.email = cleanEmail;
      }
      if (body.profilePhoto !== undefined) {
        if (!body.profilePhoto) {
          user.profilePhoto = null;
        } else if (
          typeof body.profilePhoto === "string" &&
          (/^https?:\/\//i.test(body.profilePhoto) || /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(body.profilePhoto))
        ) {
          user.profilePhoto = body.profilePhoto;
        } else {
          return json({ success: false, message: "Invalid profile photo URL." }, 400);
        }
      }
      if (body.upiId !== undefined) {
        if (body.upiId) {
          const cleanUpi = String(body.upiId).trim();
          if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(cleanUpi)) {
            return json({ success: false, message: "Enter a valid UPI ID (e.g. name@okaxis)." }, 400);
          }
          user.upiId = cleanUpi;
        } else {
          user.upiId = null;
        }
      }
      // Never overwrite an already-configured Owner PIN without verifying currentPin via /owner-lock/setup
      if (body.ownerPin && !user.ownerPinHash && /^\d{4,6}$/.test(String(body.ownerPin))) {
        user.ownerPinHash = hashSecret(String(body.ownerPin));
      }
      if (user.shopName) user.onboardingIncomplete = false;
      seedMerchantData(user._id);
      const token = buildTokenForUser(user, { role: actor.role, staffId: actor.staffId, actorName: actor.name });
      const res = json({ success: true, data: { token, user: userPayload(user) } });
      res.cookies.set("srutik_session", token, {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        partitioned: IS_PROD ? true : undefined,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    if (segments[1] === "owner-lock" && segments.length === 2 && method === "GET") {
      return json({
        success: true,
        data: {
          hasPin: Boolean(user.ownerPinHash),
          enabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
          biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
          credentialId: user.ownerBiometricEnabled ? user.ownerBiometricCredentialId : null,
        },
      });
    }

    if (segments[1] === "owner-lock" && segments[2] === "setup" && method === "POST") {
      if (!checkOwnerLockRateLimit(`setup:${user._id}`)) {
        return json({ success: false, message: "Too many attempts. Please wait a minute." }, 429);
      }
      if (actor.role === "munim") {
        return json({ success: false, message: "Only the shop owner can change Owner Desk Lock settings." }, 403);
      }
      const { enabled, newPin, currentPin } = await readBody(request);
      if (user.ownerPinHash && (newPin !== undefined || enabled === false)) {
        if (!currentPin || !verifySecret(String(currentPin).trim(), user.ownerPinHash)) {
          return json({ success: false, message: "Current Owner PIN is incorrect." }, 403);
        }
      }
      if (newPin !== undefined && newPin !== null && String(newPin).trim() !== "") {
        const cleanPin = String(newPin).trim();
        if (!/^\d{4,6}$/.test(cleanPin)) {
          return json({ success: false, message: "Owner PIN must be 4 to 6 numeric digits." }, 400);
        }
        user.ownerPinHash = hashSecret(cleanPin);
      }
      if (enabled === true) {
        if (!user.ownerPinHash) {
          return json({ success: false, message: "Set a 4 to 6 digit PIN before enabling Owner Desk Lock." }, 400);
        }
        user.ownerLockEnabled = true;
      } else if (enabled === false) {
        user.ownerLockEnabled = false;
        user.ownerBiometricEnabled = false;
        user.ownerBiometricCredentialId = null;
      }
      return json({
        success: true,
        data: {
          hasPin: Boolean(user.ownerPinHash),
          enabled: Boolean(user.ownerLockEnabled && user.ownerPinHash),
          biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
        },
      });
    }

    if (segments[1] === "owner-lock" && segments[2] === "verify" && method === "POST") {
      if (!checkOwnerLockRateLimit(`verify:${user._id}`)) {
        return json({ success: false, message: "Too many PIN attempts. Please wait a minute." }, 429);
      }
      const { pin } = await readBody(request);
      if (!user.ownerPinHash || !user.ownerLockEnabled) {
        return json({
          success: true,
          data: { verified: true, lockEnabled: false, ownerUnlockToken: null, expiresInSeconds: 0 },
        });
      }
      const cleanPin = String(pin || "").trim();
      if (!/^\d{4,6}$/.test(cleanPin) || !verifySecret(cleanPin, user.ownerPinHash)) {
        return json({ success: false, message: "Incorrect Owner PIN." }, 403);
      }
      const ownerUnlockToken = signOwnerUnlockToken(user._id);
      return json({
        success: true,
        data: {
          verified: true,
          lockEnabled: true,
          ownerUnlockToken,
          expiresInSeconds: OWNER_UNLOCK_TTL_SECONDS,
        },
      });
    }

    if (segments[1] === "owner-lock" && segments[2] === "biometric" && method === "POST") {
      if (actor.role === "munim") {
        return json({ success: false, message: "Only the shop owner can update biometric unlock." }, 403);
      }
      const { enabled, credentialId } = await readBody(request);
      if (enabled) {
        if (!user.ownerLockEnabled || !user.ownerPinHash) {
          return json({ success: false, message: "Enable an Owner PIN first before adding biometric unlock." }, 400);
        }
        const cleanCred = typeof credentialId === "string" ? credentialId.trim().slice(0, 256) : "";
        if (!cleanCred) {
          return json({ success: false, message: "Valid device biometric credential is required." }, 400);
        }
        user.ownerBiometricEnabled = true;
        user.ownerBiometricCredentialId = cleanCred;
      } else {
        user.ownerBiometricEnabled = false;
        user.ownerBiometricCredentialId = null;
      }
      return json({
        success: true,
        data: {
          biometricEnabled: Boolean(user.ownerBiometricEnabled && user.ownerBiometricCredentialId),
          credentialId: user.ownerBiometricEnabled ? user.ownerBiometricCredentialId : null,
        },
      });
    }
  }

  // ── Auth guard for all remaining routes ────────────────────────────────
  const auth = getAuthContext(request);
  if (!auth) {
    return json({ success: false, message: "Access denied: no valid session token provided." }, 401);
  }
  const { user, actor } = auth;
  const getActor = () => actor;
  const userId = user._id;
  seedMerchantData(userId);

  const requireOwnerUnlocked = () => {
    if (actor.role === "munim") {
      return json({ success: false, code: "OWNER_ONLY", message: "Owner access required." }, 403);
    }
    if (user.ownerLockEnabled && user.ownerPinHash) {
      const unlockToken = (request.headers.get("x-owner-unlock-token") || "").trim();
      if (!verifyOwnerUnlockToken(unlockToken, userId)) {
        return json(
          { success: false, code: "OWNER_LOCKED", message: "Owner Desk PIN verification required." },
          403
        );
      }
    }
    return null;
  };

  // ── /api/voice/parse & /api/voice/parse-batch ──────────────────────────
  if (segments[0] === "voice" && segments[1] === "parse" && method === "POST") {
    const { text } = await readBody(request);
    if (!text || typeof text !== "string" || !text.trim()) {
      return json({ success: false, message: "text is required." }, 400);
    }
    if (text.length > 500) {
      return json({ success: false, message: "text cannot exceed 500 characters." }, 400);
    }
    const cleanText = text.trim();
    const parsedData = await enhanceVoiceParseWithAI(cleanText, userId);
    return json({ success: true, data: parsedData });
  }

  if (segments[0] === "voice" && segments[1] === "parse-batch" && method === "POST") {
    const { text } = await readBody(request);
    if (!text || typeof text !== "string" || !text.trim()) {
      return json({ success: false, message: "text is required." }, 400);
    }
    if (text.length > 1500) {
      return json({ success: false, message: "text cannot exceed 1500 characters." }, 400);
    }
    const raw = text.trim();
    const parts = raw
      .split(/(?:,|\n|;|\band\b|\baur\b|\bani\b|और|तथा|आणि)/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (parts.length <= 1) {
      const single = await enhanceVoiceParseWithAI(raw, userId);
      if (single?.isMultiEntry && Array.isArray(single.items) && single.items.length > 1) {
        return json({
          success: true,
          data: {
            isBatch: true,
            items: single.items,
            netRemaining: single.netRemaining ?? null,
            netSummary: single.netSummary ?? null,
          },
        });
      }
      return json({ success: true, data: { isBatch: false, items: [single] } });
    }
    const wholeParsed = parseVoiceTranscript(raw, userId);
    if (
      wholeParsed?.isMultiEntry &&
      Array.isArray(wholeParsed.items) &&
      wholeParsed.items.length >= 2 &&
      (wholeParsed.netRemaining !== null || wholeParsed.netSummary)
    ) {
      const aiWhole = await enhanceVoiceParseWithAI(raw, userId);
      if (aiWhole?.isMultiEntry && Array.isArray(aiWhole.items) && aiWhole.items.length >= 2) {
        return json({
          success: true,
          data: {
            isBatch: true,
            items: aiWhole.items,
            netRemaining: aiWhole.netRemaining ?? wholeParsed.netRemaining ?? null,
            netSummary: aiWhole.netSummary ?? wholeParsed.netSummary ?? null,
          },
        });
      }
      return json({
        success: true,
        data: {
          isBatch: true,
          items: wholeParsed.items,
          netRemaining: wholeParsed.netRemaining ?? null,
          netSummary: wholeParsed.netSummary ?? null,
        },
      });
    }
    const rawItems = await Promise.all(
      parts.slice(0, 10).map(async (seg) => ({
        seg,
        item: await enhanceVoiceParseWithAI(seg, userId),
      }))
    );
    let lastCustomer = null;
    const items = rawItems.map(({ seg, item }) => {
      const validType = ["credit", "payment", "cashbook_in", "cashbook_out"].includes(item?.type);
      const isCashbook = validType && (item.type === "cashbook_in" || item.type === "cashbook_out");
      const resolvedName = isCashbook ? null : String(item?.customerName || "").trim() || lastCustomer || null;
      if (String(item?.customerName || "").trim() && !isCashbook) {
        lastCustomer = String(item.customerName).trim();
      }
      const missingAmount = !(Number(item?.amount || 0) > 0);
      const missingType = !validType;
      const missingCustomer =
        !missingType &&
        (item.type === "credit" || item.type === "payment") &&
        !resolvedName;
      return {
        ...item,
        customerName: resolvedName,
        raw: item?.raw || seg,
        needsClarification: Boolean(missingAmount || missingType || missingCustomer),
      };
    });
    return json({ success: true, data: { isBatch: items.length > 1, items } });
  }

  // ── /api/customers ─────────────────────────────────────────────────────
  if (segments[0] === "customers") {
    // GET /api/customers (no N+1 recalculation on read; balances maintained on writes)
    if (segments.length === 1 && method === "GET") {
      const sort = url.searchParams.get("sort");
      const { branch: activeBranch, error: branchErr } = resolveBranchScope(request, store, userId);
      if (branchErr) return branchErr;
      let items = store.customers.filter((c) => c.userId === userId && c.isActive !== false && matchBranch(c, activeBranch));
      if (sort === "highDue") items.sort((a, b) => (b.totalOwed || 0) - (a.totalOwed || 0));
      else if (sort === "recentActivity") items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      else if (sort === "createdAt") items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      else items.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || a.name.localeCompare(b.name));

      return json({
        success: true,
        data: {
          items,
          pagination: { total: items.length, page: 1, limit: items.length, totalPages: 1 },
        },
      });
    }

    // POST /api/customers/merge (Owner-only cross-script duplicate merge)
    if (segments.length === 2 && segments[1] === "merge" && method === "POST") {
      if (actor.role === "munim") {
        return json({ success: false, message: "Only the shop owner can merge customer accounts." }, 403);
      }
      const { sourceCustomerId, targetCustomerId } = await readBody(request);
      if (!sourceCustomerId || !targetCustomerId || sourceCustomerId === targetCustomerId) {
        return json({ success: false, message: "Select two different customer accounts to merge." }, 400);
      }
      const source = store.customers.find((c) => c._id === sourceCustomerId && c.userId === userId && c.isActive !== false);
      const target = store.customers.find((c) => c._id === targetCustomerId && c.userId === userId && c.isActive !== false);
      if (!source || !target) {
        return json({ success: false, message: "Customer account not found." }, 404);
      }
      let movedEntries = 0;
      for (const e of store.entries) {
        if (e.userId === userId && e.customerId === source._id) {
          e.customerId = target._id;
          movedEntries += 1;
        }
      }
      for (const r of store.reminders) {
        if (r.userId === userId && r.customerId === source._id) r.customerId = target._id;
      }
      for (const s of store.subscriptions) {
        if (s.userId === userId && s.customerId === source._id) {
          s.customerId = target._id;
          s.customerName = target.name;
        }
      }
      for (const p of store.installments) {
        if (p.userId === userId && p.customerId === source._id) p.customerId = target._id;
      }
      if (!target.phone && source.phone) target.phone = source.phone;
      if (!target.promiseDate && source.promiseDate) {
        target.promiseDate = source.promiseDate;
        target.promiseNote = source.promiseNote || target.promiseNote;
      }
      if (source.pinned && !target.pinned) target.pinned = true;
      if ((source.creditLimit || 0) > (target.creditLimit || 0)) target.creditLimit = source.creditLimit;

      source.isActive = false;
      source.passbookRevoked = true;
      source.totalOwed = 0;
      source.totalOwedPaise = 0;
      source.advanceBalance = 0;
      source.advancePaise = 0;
      target.updatedAt = new Date().toISOString();

      selfHealCustomerBalances(target._id);
      calculateRisk(target._id);

      return json({
        success: true,
        data: {
          customer: target,
          mergedFromId: source._id,
          mergedFromName: source.name,
          movedEntries,
        },
      });
    }

    // POST /api/customers
    if (segments.length === 1 && method === "POST") {
      const { name, phone, creditLimit, branchId, forceCreate } = await readBody(request);
      if (!name || !name.trim()) return json({ success: false, message: "name is required" }, 400);
      const cleanName = name.trim();
      let normalizedPhone = null;
      if (phone !== undefined && phone !== null && String(phone).trim() !== "") {
        normalizedPhone = normalizeIndianPhone10(phone);
        if (!normalizedPhone) {
          return json({ success: false, message: "Enter a valid 10-digit Indian mobile number" }, 400);
        }
        const dupPhone = store.customers.find(
          (c) => c.userId === userId && c.isActive !== false && c.phone === normalizedPhone
        );
        if (dupPhone) {
          return json({ success: false, message: `Phone number is already assigned to ${dupPhone.name}.` }, 409);
        }
      }
      const { branch: resolvedBranch, error: branchErr } = resolveBranchScope(request, store, userId, branchId);
      if (branchErr) return branchErr;
      const targetBranchId = branchIdForCreate(resolvedBranch);
      const activeUserCustomers = store.customers.filter(
        (c) => c.userId === userId && c.isActive !== false && (c.branchId || null) === targetBranchId
      );
      const existingMatch = findMatchingCustomer(activeUserCustomers, cleanName);
      if (existingMatch && !forceCreate) {
        return json({ success: true, data: existingMatch, matchedExisting: true }, 200);
      }
      const now = new Date().toISOString();
      const expiryDays = Number(process.env.PASSBOOK_EXPIRY_DAYS) || 30;
      const customer = {
        _id: makeId(),
        userId,
        branchId: targetBranchId,
        name: cleanName,
        phone: normalizedPhone,
        totalOwed: 0,
        totalOwedPaise: 0,
        advanceBalance: 0,
        advancePaise: 0,
        creditLimit: Number(creditLimit) > 0 ? Number(creditLimit) : 10000,
        passbookToken: generatePassbookToken(),
        passbookExpiresAt: new Date(Date.now() + expiryDays * 86400000).toISOString(),
        passbookRevoked: false,
        riskScore: "low",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      store.customers.push(customer);
      return json({ success: true, data: customer }, 201);
    }

    const id = segments[1];
    const customer = store.customers.find((c) => c._id === id && c.userId === userId);
    if (!customer) return json({ success: false, message: "Customer not found or access denied." }, 404);

    // GET /api/customers/:id/installments
    if (segments.length === 3 && segments[2] === "installments" && method === "GET") {
      const list = store.installments
        .filter((i) => i.customerId === id && i.userId === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return json({ success: true, data: { items: list } });
    }

    // POST /api/customers/:id/installments
    if (segments.length === 3 && segments[2] === "installments" && method === "POST") {
      const { totalAmount, parts = 3, frequencyDays = 7, title } = await readBody(request);
      const numTotal = Number(totalAmount || customer.totalOwed || 0);
      const numParts = Math.max(2, Math.min(12, Number(parts) || 3));
      const freq = Math.max(1, Number(frequencyDays) || 7);
      if (numTotal <= 0) {
        return json({ success: false, message: "totalAmount must be greater than 0." }, 400);
      }
      const perPart = Math.floor(numTotal / numParts);
      const remainder = numTotal - perPart * numParts;
      const partList = [];
      for (let i = 0; i < numParts; i++) {
        partList.push({
          index: i + 1,
          dueDate: addDaysIST(i * freq),
          amount: i === numParts - 1 ? perPart + remainder : perPart,
          status: "pending",
          paidAt: null,
        });
      }
      const plan = {
        _id: makeId(),
        userId,
        customerId: id,
        title: (title && String(title).trim()) || `${numParts}-Part Split Plan`,
        totalAmount: numTotal,
        parts: partList,
        createdAt: new Date().toISOString(),
      };
      store.installments.push(plan);
      return json({ success: true, data: plan }, 201);
    }

    // POST /api/customers/:id/installments/:planId/pay-part
    if (segments.length === 5 && segments[2] === "installments" && segments[4] === "pay-part" && method === "POST") {
      const plan = store.installments.find((p) => p._id === segments[3] && p.customerId === id && p.userId === userId);
      if (!plan) return json({ success: false, message: "Installment plan not found." }, 404);
      const body = await readBody(request);
      const { partIndex, paymentMode = "cash" } = body;
      const rawIdem = request.headers.get("idempotency-key") || body.idempotencyKey;
      const idemKey = typeof rawIdem === "string" && rawIdem.trim() ? rawIdem.trim() : null;
      if (idemKey) {
        const existingId = store.idempotencyMap[`${userId}:part:${idemKey}`];
        if (existingId) {
          const existing = store.entries.find((e) => e._id === existingId && !e.deletedAt);
          if (existing) {
            return json({ success: true, data: { plan, customer, entry: populateEntry(existing), deduplicated: true } }, 200);
          }
        }
      }
      const part = plan.parts.find((pt) => pt.index === Number(partIndex));
      if (!part) return json({ success: false, message: "Installment part not found." }, 404);
      if (part.status === "paid") return json({ success: false, message: "Part already settled." }, 400);

      const now = new Date().toISOString();
      part.status = "paid";
      part.paidAt = now;

      const payPaise = rupeesToPaise(part.amount);
      const payEntry = {
        _id: makeId(),
        userId,
        customerId: id,
        amount: paiseToRupees(payPaise),
        amountPaise: payPaise,
        remainingAmount: 0,
        remainingPaise: 0,
        type: "payment",
        paymentMode: ["cash", "upi", "bank", "other"].includes(paymentMode) ? paymentMode : "cash",
        status: "paid",
        dueDate: null,
        note: `${plan.title} · Part ${part.index}/${plan.parts.length}`,
        recordedBy: actor.name,
        deletedAt: null,
        history: [],
        createdAt: now,
        updatedAt: now,
      };
      if (idemKey) store.idempotencyMap[`${userId}:part:${idemKey}`] = payEntry._id;
      store.entries.push(payEntry);
      customer.totalOwed = selfHealCustomerBalances(id);
      calculateRisk(id);

      return json({ success: true, data: { plan, customer, entry: populateEntry(payEntry) } });
    }

    // GET /api/customers/:id/details
    if (segments.length === 3 && segments[2] === "details" && method === "GET") {
      customer.totalOwed = selfHealCustomerBalances(id);
      calculateRisk(id);
      const entries = store.entries
        .filter((e) => e.customerId === id && !e.deletedAt)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const totalTakenPaise = entries
        .filter((e) => e.type === "credit")
        .reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
      const totalPaidPaise = entries
        .filter((e) => e.type === "payment")
        .reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
      const totalTaken = parseFloat((totalTakenPaise / 100).toFixed(2));
      const totalPaid = parseFloat((totalPaidPaise / 100).toFixed(2));
      return json({
        success: true,
        data: {
          customer,
          stats: { totalTaken, totalPaid, advanceBalance: Number(customer.advanceBalance || 0), avgDelay: 0 },
          recentTransactions: entries.slice(0, 10),
        },
      });
    }

    // GET /api/customers/:id
    if (segments.length === 2 && method === "GET") {
      customer.totalOwed = selfHealCustomerBalances(id);
      calculateRisk(id);
      return json({ success: true, data: customer });
    }

    // PATCH /api/customers/:id
    if (segments.length === 2 && method === "PATCH") {
      const body = await readBody(request);
      if (body.name !== undefined) {
        const cleanName = String(body.name).trim().slice(0, 100);
        if (!cleanName) return json({ success: false, message: "Customer name cannot be empty." }, 400);
        customer.name = cleanName;
      }
      if (body.phone !== undefined) {
        if (body.phone && String(body.phone).trim()) {
          const normalized = normalizeIndianPhone10(body.phone);
          if (!normalized) {
            return json({ success: false, message: "Enter a valid 10-digit Indian mobile number" }, 400);
          }
          const dupPhone = store.customers.find(
            (c) => c._id !== id && c.userId === userId && c.isActive !== false && c.phone === normalized
          );
          if (dupPhone) {
            return json({ success: false, message: `Phone number is already assigned to ${dupPhone.name}.` }, 409);
          }
          customer.phone = normalized;
        } else {
          customer.phone = null;
        }
      }
      if (body.isActive === true && !customer.isActive) {
        const targetPhone = customer.phone;
        if (targetPhone) {
          const dupActive = store.customers.find(
            (c) => c._id !== id && c.userId === userId && c.isActive !== false && c.phone === targetPhone
          );
          if (dupActive) {
            return json({ success: false, message: `Cannot restore: phone number is already assigned to active customer ${dupActive.name}.` }, 409);
          }
        }
      }
      if (body.isActive !== undefined) customer.isActive = Boolean(body.isActive);
      if (body.pinned !== undefined) customer.pinned = Boolean(body.pinned);
      if (body.creditLimit !== undefined) {
        const lim = Number(body.creditLimit);
        if (!isNaN(lim) && lim >= 0) customer.creditLimit = lim;
      }
      if (body.promiseDate !== undefined) customer.promiseDate = body.promiseDate || null;
      if (body.promiseNote !== undefined) customer.promiseNote = body.promiseNote ? String(body.promiseNote).trim() : null;
      customer.updatedAt = new Date().toISOString();
      return json({ success: true, data: customer });
    }
  }

  // ── /api/entries ───────────────────────────────────────────────────────
  if (segments[0] === "entries") {
    // GET /api/entries/trash
    if (segments[1] === "trash" && segments.length === 2 && method === "GET") {
      if (actor.role === "munim") return json({ success: false, message: "Owner access required." }, 403);
      const items = store.entries
        .filter((e) => e.userId === userId && e.deletedAt)
        .sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt))
        .map(populateEntry);
      return json({ success: true, data: { items, total: items.length } });
    }

    // POST /api/entries/batch
    if (segments[1] === "batch" && segments.length === 2 && method === "POST") {
      const body = await readBody(request);
      const { entries: batch } = body;
      if (!Array.isArray(batch) || batch.length === 0) {
        return json({ success: false, message: "entries array is required." }, 400);
      }
      if (batch.length > 10) {
        return json({ success: false, message: "Maximum 10 batch entries allowed per request." }, 400);
      }

      const { branch: requestBranch, error: reqBranchErr } = resolveBranchScope(request, store, userId, body.branchId);
      if (reqBranchErr) return reqBranchErr;

      const errors = [];
      const prepared = [];
      const activeUsers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);

      for (let i = 0; i < batch.length; i++) {
        const item = batch[i] || {};
        if (item.needsClarification === true) {
          errors.push({ index: i, message: `Entry #${i + 1} still needs clarification.` });
          continue;
        }
        const type = item.type;
        if (!["credit", "payment", "cashbook_in", "cashbook_out"].includes(type)) {
          errors.push({ index: i, message: `Entry #${i + 1} has missing or invalid transaction type.` });
          continue;
        }
        const numAmount = Number(item.amount);
        const amountPaise = Number.isFinite(numAmount) ? rupeesToPaise(numAmount) : 0;
        if (!Number.isFinite(numAmount) || numAmount <= 0 || amountPaise <= 0) {
          errors.push({ index: i, message: `Entry #${i + 1} must have a positive amount.` });
          continue;
        }
        let itemBranch = requestBranch;
        if (item.branchId !== undefined) {
          const { branch: b, error: bErr } = resolveBranchScope(request, store, userId, item.branchId);
          if (bErr) return bErr;
          itemBranch = b;
        }

        const rawMode = item.paymentMethod ?? item.paymentMode;
        const paymentMode =
          type === "credit" ? null : ["cash", "upi", "bank", "other"].includes(rawMode) ? rawMode : "cash";

        if (type === "cashbook_in" || type === "cashbook_out") {
          prepared.push({
            index: i,
            item,
            type,
            amountPaise,
            numAmount: paiseToRupees(amountPaise),
            paymentMode,
            branchId: branchIdForCreate(itemBranch),
            customer: null,
          });
          continue;
        }

        let customer = null;
        if (item.customerId) {
          customer = activeUsers.find((c) => c._id === item.customerId);
          if (!customer) {
            errors.push({ index: i, message: `Entry #${i + 1} references an unknown customer.` });
            continue;
          }
        } else {
          const cleanName = typeof item.customerName === "string" ? item.customerName.trim() : "";
          if (!cleanName) {
            errors.push({ index: i, message: `Entry #${i + 1} requires a customer name.` });
            continue;
          }
          customer = findMatchingCustomer(activeUsers, cleanName);
          if (!customer && item.phone) {
            const normPhone = normalizeIndianPhone10(item.phone);
            if (!normPhone) {
              errors.push({ index: i, message: `Entry #${i + 1} has an invalid 10-digit Indian phone.` });
              continue;
            }
            const dupPhone = activeUsers.find((c) => c.phone && normalizeIndianPhone10(c.phone) === normPhone);
            if (dupPhone) {
              errors.push({ index: i, message: `Entry #${i + 1} phone already belongs to ${dupPhone.name}.` });
              continue;
            }
          }
        }

        prepared.push({
          index: i,
          item,
          type,
          amountPaise,
          numAmount: paiseToRupees(amountPaise),
          paymentMode,
          branchId: branchIdForCreate(itemBranch),
          customer,
          newCustomerName: customer ? null : String(item.customerName).trim(),
          newCustomerPhone: customer || !item.phone ? null : normalizeIndianPhone10(item.phone),
        });
      }

      if (errors.length > 0) {
        return json(
          {
            success: false,
            code: "BATCH_VALIDATION_FAILED",
            message: errors[0].message,
            errors,
          },
          400
        );
      }

      const created = [];
      const touchedCustomerIds = new Set();
      const now = new Date().toISOString();
      const expiryDays = Number(process.env.PASSBOOK_EXPIRY_DAYS) || 30;

      for (const p of prepared) {
        const itemTxIso = resolveEntryTimestamp(p.item.transactionDate ?? body.transactionDate).toISOString();
        if (p.type === "cashbook_in" || p.type === "cashbook_out") {
          const entry = {
            _id: makeId(),
            userId,
            branchId: p.branchId,
            customerId: null,
            amount: p.numAmount,
            amountPaise: p.amountPaise,
            remainingAmount: 0,
            remainingPaise: 0,
            type: p.type,
            paymentMode: p.paymentMode,
            paymentMethod: p.paymentMode,
            status: "paid",
            settledAt: itemTxIso,
            dueDate: p.item.dueDate || null,
            note: p.item.note || null,
            voiceTranscript: p.item.voiceTranscript || null,
            proofUrl: null,
            recordedBy: actor.name,
            deletedAt: null,
            history: [],
            createdAt: itemTxIso,
            updatedAt: itemTxIso,
          };
          store.entries.push(entry);
          created.push(populateEntry(entry));
          continue;
        }

        let customer = p.customer;
        if (!customer) {
          const liveUsers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
          customer = findMatchingCustomer(liveUsers, p.newCustomerName);
          if (!customer) {
            customer = {
              _id: makeId(),
              userId,
              branchId: p.branchId,
              name: p.newCustomerName,
              phone: p.newCustomerPhone,
              totalOwed: 0,
              totalOwedPaise: 0,
              advanceBalance: 0,
              advancePaise: 0,
              creditLimit: 10000,
              passbookToken: generatePassbookToken(),
              passbookExpiresAt: new Date(Date.now() + expiryDays * 86400000).toISOString(),
              passbookRevoked: false,
              riskScore: "low",
              pinned: false,
              promiseDate: null,
              promiseNote: null,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            };
            store.customers.push(customer);
          }
        }

        const entry = {
          _id: makeId(),
          userId,
          branchId: p.branchId ?? customer.branchId ?? null,
          customerId: customer._id,
          amount: p.numAmount,
          amountPaise: p.amountPaise,
          remainingAmount: p.type === "credit" ? p.numAmount : 0,
          remainingPaise: p.type === "credit" ? p.amountPaise : 0,
          type: p.type,
          paymentMode: p.paymentMode,
          paymentMethod: p.paymentMode || "cash",
          status: p.type === "credit" ? "pending" : "paid",
          settledAt: p.type === "credit" ? null : itemTxIso,
          dueDate: p.type === "payment" ? null : p.item.dueDate || null,
          note: p.item.note || (p.type === "credit" ? "Voice batch credit" : `Payment via ${p.paymentMode}`),
          voiceTranscript: p.item.voiceTranscript || null,
          proofUrl: null,
          recordedBy: actor.name,
          deletedAt: null,
          history: [],
          createdAt: itemTxIso,
          updatedAt: itemTxIso,
        };
        store.entries.push(entry);
        touchedCustomerIds.add(customer._id);
        created.push(populateEntry(entry));
      }

      for (const cid of touchedCustomerIds) {
        selfHealCustomerBalances(cid);
        calculateRisk(cid);
      }

      return json({ success: true, data: { items: created, count: created.length } }, 201);
    }

    // GET /api/entries/customer/:customerId
    if (segments[1] === "customer" && segments[2] && method === "GET") {
      const customerId = segments[2];
      const entries = store.entries
        .filter((e) => e.userId === userId && e.customerId === customerId && !e.deletedAt)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return json({ success: true, data: entries });
    }

    // GET /api/entries
    if (segments.length === 1 && method === "GET") {
      const customerId = url.searchParams.get("customerId");
      const type = url.searchParams.get("type");
      const status = url.searchParams.get("status");
      const includeEdited = url.searchParams.get("hasHistory") === "true";
      const page = Number(url.searchParams.get("page") || 1);
      const limit = Number(url.searchParams.get("limit") || 20);
      const sort = url.searchParams.get("sort") || "-createdAt";
      const { branch: activeBranch, error: branchErr } = resolveBranchScope(request, store, userId);
      if (branchErr) return branchErr;

      let items = store.entries.filter((e) => e.userId === userId && !e.deletedAt && matchBranch(e, activeBranch));
      if (customerId) items = items.filter((e) => e.customerId === customerId);
      if (type) items = items.filter((e) => e.type === type);
      if (status) items = items.filter((e) => e.status === status);
      if (includeEdited) items = items.filter((e) => Array.isArray(e.history) && e.history.length > 0);

      const desc = sort.startsWith("-");
      const key = desc ? sort.slice(1) : sort;
      items.sort((a, b) => {
        const av = key === "amount" ? a.amount : new Date(a[key] || 0).getTime();
        const bv = key === "amount" ? b.amount : new Date(b[key] || 0).getTime();
        return desc ? bv - av : av - bv;
      });

      const total = items.length;
      const start = (page - 1) * limit;
      const paged = items.slice(start, start + limit).map(populateEntry);

      return json({
        success: true,
        data: {
          items: paged,
          pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
        },
      });
    }

    // POST /api/entries
    if (segments.length === 1 && method === "POST") {
      const body = await readBody(request);
      const { customerId, customerName, amount, type, status: rawStatus, dueDate, transactionDate, note, voiceTranscript, proofUrl, phone, customerPhone, paymentMode: rawMode } = body;
      const rawPhone = phone ?? customerPhone;
      const numAmount = Number(amount);

      if (!amount || isNaN(numAmount) || numAmount <= 0) {
        return json({ success: false, message: "amount must be a positive number (rupees)." }, 400);
      }
      if (!["credit", "payment", "cashbook_in", "cashbook_out"].includes(type)) {
        return json({ success: false, message: "type must be credit, payment, cashbook_in, or cashbook_out." }, 400);
      }

      const rawIdem = request.headers.get("idempotency-key") || body.idempotencyKey;
      const idemKey = typeof rawIdem === "string" && rawIdem.trim() ? rawIdem.trim() : null;
      if (idemKey) {
        const scopedKey = `${userId}:${idemKey}`;
        const existingId = store.idempotencyMap[scopedKey];
        if (existingId) {
          const existing = store.entries.find((e) => e._id === existingId && !e.deletedAt);
          if (existing) {
            return json({ success: true, data: { entry: populateEntry(existing), deduplicated: true, idempotentReplay: true } }, 200);
          }
        }
      }

      const rawInputMode = body.paymentMethod ?? rawMode;
      const paymentMode =
        type === "credit" ? null : ["cash", "upi", "bank", "other"].includes(rawInputMode) ? rawInputMode : "cash";
      const { branch: resolvedBranch, error: branchErr } = resolveBranchScope(request, store, userId, body.branchId);
      if (branchErr) return branchErr;
      const entryBranchId = branchIdForCreate(resolvedBranch);
      const now = new Date().toISOString();
      const txIso = resolveEntryTimestamp(transactionDate).toISOString();
      const effectiveDueDate = type === "payment" ? null : dueDate || null;
      if (type === "cashbook_in" || type === "cashbook_out") {
        const entry = {
          _id: makeId(),
          userId,
          branchId: entryBranchId,
          customerId: null,
          amount: numAmount,
          amountPaise: rupeesToPaise(numAmount),
          remainingAmount: 0,
          remainingPaise: 0,
          type,
          paymentMode,
          status: "paid",
          settledAt: txIso,
          dueDate: effectiveDueDate,
          note: note || null,
          voiceTranscript: voiceTranscript || null,
          proofUrl: proofUrl || null,
          recordedBy: actor.name,
          deletedAt: null,
          history: [],
          createdAt: txIso,
          updatedAt: txIso,
        };
        store.entries.push(entry);
        if (idemKey) store.idempotencyMap[`${userId}:${idemKey}`] = entry._id;
        return json({ success: true, data: { entry } }, 201);
      }

      if (!customerId && !customerName) {
        return json({ success: false, message: "customerId or customerName is required." }, 400);
      }

      if (!idemKey && customerId && isDuplicateEntry(customerId, numAmount)) {
        return json({ success: false, message: "Duplicate entry detected. Please wait a moment." }, 409);
      }

      let customer = null;
      let isNew = false;
      if (customerId) {
        customer = store.customers.find((c) => c._id === customerId && c.userId === userId);
        if (!customer) return json({ success: false, message: "Customer not found." }, 404);
      } else {
        const userCustomers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
        customer = findMatchingCustomer(userCustomers, customerName.trim());
        if (!customer) {
          let normalizedPhone = null;
          if (rawPhone !== undefined && rawPhone !== null && String(rawPhone).trim() !== "") {
            normalizedPhone = normalizeIndianPhone10(rawPhone);
            if (!normalizedPhone) {
              return json({ success: false, message: "Enter a valid 10-digit Indian mobile number." }, 400);
            }
            const dup = userCustomers.find((c) => c.phone && normalizeIndianPhone10(c.phone) === normalizedPhone);
            if (dup) {
              return json({ success: false, message: `A customer with this phone number already exists (${dup.name}).` }, 409);
            }
          }
          isNew = true;
          const expiryDays = Number(process.env.PASSBOOK_EXPIRY_DAYS) || 30;
          customer = {
            _id: makeId(),
            userId,
            name: customerName.trim(),
            phone: normalizedPhone,
            totalOwed: 0,
            totalOwedPaise: 0,
            advanceBalance: 0,
            advancePaise: 0,
            creditLimit: 10000,
            passbookToken: generatePassbookToken(),
            passbookExpiresAt: new Date(Date.now() + expiryDays * 86400000).toISOString(),
            passbookRevoked: false,
            riskScore: "low",
            pinned: false,
            promiseDate: null,
            promiseNote: null,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          };
          store.customers.push(customer);
        }
      }

      const entry = {
        _id: makeId(),
        userId,
        branchId: entryBranchId ?? customer.branchId ?? null,
        customerId: customer._id,
        amount: numAmount,
        amountPaise: rupeesToPaise(numAmount),
        remainingAmount: type === "credit" ? numAmount : 0,
        remainingPaise: type === "credit" ? rupeesToPaise(numAmount) : 0,
        type,
        paymentMode,
        status: type === "credit" ? "pending" : "paid",
        settledAt: type === "credit" ? null : txIso,
        dueDate: effectiveDueDate,
        note: note || null,
        voiceTranscript: voiceTranscript || null,
        proofUrl: proofUrl || null,
        recordedBy: actor.name,
        deletedAt: null,
        history: [],
        createdAt: txIso,
        updatedAt: txIso,
      };
      if (idemKey) store.idempotencyMap[`${userId}:${idemKey}`] = entry._id;
      store.entries.push(entry);
      selfHealCustomerBalances(customer._id);
      calculateRisk(customer._id);

      return json(
        {
          success: true,
          data: {
            entry: populateEntry(entry),
            customer: {
              _id: customer._id,
              name: customer.name,
              phone: customer.phone || null,
              totalOwed: customer.totalOwed,
              riskScore: customer.riskScore,
              isNew,
            },
          },
        },
        201
      );
    }

    const id = segments[1];
    const entry = store.entries.find((e) => e._id === id && e.userId === userId);
    if (!entry) return json({ success: false, message: "Entry not found or access denied." }, 404);

    // GET /api/entries/:id
    if (segments.length === 2 && method === "GET") {
      return json({ success: true, data: populateEntry(entry) });
    }

    // PATCH /api/entries/:id (edit entry with audit history)
    if (segments.length === 2 && method === "PATCH") {
      const body = await readBody(request);
      const before = { amount: entry.amount, type: entry.type, note: entry.note, dueDate: entry.dueDate, paymentMode: entry.paymentMode || null };
      const changes = [];
      if (body.amount !== undefined) {
        const num = Number(body.amount);
        if (!Number.isFinite(num) || num <= 0) return json({ success: false, message: "amount must be a positive finite number." }, 400);
        const nextPaise = rupeesToPaise(num);
        if (nextPaise <= 0) return json({ success: false, message: "amount must be positive." }, 400);
        const nextRupees = paiseToRupees(nextPaise);
        const currentPaise =
          typeof entry.amountPaise === "number" ? entry.amountPaise : rupeesToPaise(entry.amount);
        if (nextPaise !== currentPaise || nextRupees !== entry.amount) {
          changes.push({ field: "amount", from: entry.amount, to: nextRupees });
          entry.amount = nextRupees;
          entry.amountPaise = nextPaise;
        }
      }
      if (body.note !== undefined && body.note !== entry.note) {
        changes.push({ field: "note", from: entry.note || "", to: body.note || "" });
        entry.note = body.note ? String(body.note).trim() : null;
      }
      if (body.dueDate !== undefined && body.dueDate !== entry.dueDate) {
        changes.push({ field: "dueDate", from: entry.dueDate || "", to: body.dueDate || "" });
        entry.dueDate = body.dueDate || null;
      }
      const rawEditMode = body.paymentMethod !== undefined ? body.paymentMethod : body.paymentMode;
      if (rawEditMode !== undefined && rawEditMode !== entry.paymentMode) {
        const valid = ["cash", "upi", "bank", "other"].includes(rawEditMode) ? rawEditMode : null;
        changes.push({ field: "paymentMode", from: entry.paymentMode || "none", to: valid || "none" });
        entry.paymentMode = valid;
      }
      if (body.type !== undefined && ["credit", "payment", "cashbook_in", "cashbook_out"].includes(body.type) && body.type !== entry.type) {
        changes.push({ field: "type", from: entry.type, to: body.type });
        entry.type = body.type;
      }
      const now = new Date().toISOString();
      if (changes.length > 0) {
        if (!Array.isArray(entry.history)) entry.history = [];
        entry.history.push({ editedAt: now, editedBy: actor.name, changes, before });
        entry.updatedAt = now;
        if (entry.customerId) { selfHealCustomerBalances(entry.customerId); calculateRisk(entry.customerId); }
      }
      return json({ success: true, data: populateEntry(entry) });
    }

    // POST /api/entries/:id/restore
    if (segments[2] === "restore" && method === "POST") {
      if (actor.role === "munim") return json({ success: false, message: "Owner access required." }, 403);
      entry.deletedAt = null;
      entry.updatedAt = new Date().toISOString();
      if (entry.customerId) { selfHealCustomerBalances(entry.customerId); calculateRisk(entry.customerId); }
      return json({ success: true, data: populateEntry(entry) });
    }

    // DELETE /api/entries/:id/permanent
    if (segments[2] === "permanent" && method === "DELETE") {
      if (actor.role === "munim") {
        return json({ success: false, message: "Only Owner Desk can permanently delete ledger entries." }, 403);
      }
      const idx = store.entries.findIndex((e) => e._id === id);
      const custId = entry.customerId;
      store.entries.splice(idx, 1);
      if (custId) { selfHealCustomerBalances(custId); calculateRisk(custId); }
      return json({ success: true, message: "Entry permanently deleted." });
    }

    // DELETE /api/entries/:id (soft delete -> Trash)
    if (segments.length === 2 && method === "DELETE") {
      entry.deletedAt = new Date().toISOString();
      entry.updatedAt = entry.deletedAt;
      if (entry.customerId) { selfHealCustomerBalances(entry.customerId); calculateRisk(entry.customerId); }
      return json({ success: true, message: "Moved to Trash.", data: { id: entry._id, deletedAt: entry.deletedAt } });
    }

    // PATCH /api/entries/:id/status
    if (segments[2] === "status" && method === "PATCH") {
      const { status } = await readBody(request);
      if (status === "paid" && entry.type === "credit") {
        return json({
          success: false,
          message: "Record a payment via POST /api/entries/:id/pay to mark a credit entry as paid.",
        }, 400);
      }
      if (!["pending", "overdue", "disputed"].includes(status)) {
        return json({ success: false, message: "Invalid status value." }, 400);
      }
      entry.status = status;
      entry.updatedAt = new Date().toISOString();
      if (entry.customerId) calculateRisk(entry.customerId);
      return json({ success: true, data: populateEntry(entry) });
    }

    // POST /api/entries/:id/pay
    if (segments[2] === "pay" && method === "POST") {
      const body = await readBody(request);
      const { paidAmount, paymentMethod = "cash" } = body;
      const numPaid = parseFloat(paidAmount);
      if (isNaN(numPaid) || numPaid <= 0) {
        return json({ success: false, message: "paidAmount must be a positive number." }, 400);
      }

      const rawIdem = request.headers.get("idempotency-key") || body.idempotencyKey;
      const idemKey = typeof rawIdem === "string" && rawIdem.trim() ? rawIdem.trim() : null;
      if (idemKey) {
        const existingId = store.idempotencyMap[`${userId}:pay:${idemKey}`];
        if (existingId) {
          const existingPay = store.entries.find((e) => e._id === existingId && !e.deletedAt);
          if (existingPay) {
            if (
              String(existingPay.linkedEntryId) !== String(entry._id) ||
              rupeesToPaise(existingPay.amount) !== rupeesToPaise(numPaid)
            ) {
              return json({ success: false, message: "Idempotency key was already used for a different payment." }, 409);
            }
            const customer = store.customers.find((c) => c._id === entry.customerId);
            const receipt = generateReceipt(entry, customer, user);
            return json({
              success: true,
              data: {
                entry: populateEntry(entry),
                paymentEntry: existingPay,
                summary: { paidAmount: existingPay.amount, remainingAmount: entry.remainingAmount ?? 0, deduplicated: true },
                receipt,
              },
            });
          }
        }
      }

      const validMode = ["cash", "upi", "bank", "other"].includes(paymentMethod) ? paymentMethod : "cash";
      const now = new Date().toISOString();
      const paymentEntry = {
        _id: makeId(),
        userId,
        branchId: entry.branchId ?? null,
        customerId: entry.customerId,
        linkedEntryId: entry._id,
        amount: numPaid,
        amountPaise: rupeesToPaise(numPaid),
        remainingAmount: 0,
        type: "payment",
        paymentMode: validMode,
        paymentMethod: validMode,
        status: "paid",
        dueDate: null,
        note: `Payment via ${validMode}`,
        deletedAt: null,
        history: [],
        createdAt: now,
        updatedAt: now,
      };
      if (idemKey) store.idempotencyMap[`${userId}:pay:${idemKey}`] = paymentEntry._id;
      store.entries.push(paymentEntry);
      selfHealCustomerBalances(entry.customerId);
      calculateRisk(entry.customerId);
      const customer = store.customers.find((c) => c._id === entry.customerId);
      const receipt = generateReceipt(entry, customer, user);
      return json({
        success: true,
        data: {
          entry: populateEntry(entry),
          paymentEntry,
          summary: { paidAmount: numPaid, remainingAmount: entry.remainingAmount ?? 0 },
          receipt,
        },
      });
    }

    // GET /api/entries/:id/receipt
    if (segments[2] === "receipt" && method === "GET") {
      const customer = store.customers.find((c) => c._id === entry.customerId);
      return json({ success: true, data: generateReceipt(entry, customer, user) });
    }

    // GET /api/entries/:id/payments
    if (segments[2] === "payments" && method === "GET") {
      const payments = store.entries.filter((e) => e.linkedEntryId === id && e.type === "payment");
      return json({ success: true, data: payments });
    }
  }

  // ── /api/dashboard/* ───────────────────────────────────────────────────
  if (segments[0] === "dashboard") {
    const { branch: activeBranch, error: branchErr } = resolveBranchScope(request, store, userId);
    if (branchErr) return branchErr;
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false && matchBranch(c, activeBranch));
    const entries = store.entries.filter((e) => e.userId === userId && !e.deletedAt && matchBranch(e, activeBranch));
    for (const c of customers) {
      c.totalOwed = selfHealCustomerBalances(c._id);
      calculateRisk(c._id);
    }

    const totalPending = parseFloat(customers.reduce((s, c) => s + (c.totalOwed || 0), 0).toFixed(2));
    const totalAdvance = parseFloat(customers.reduce((s, c) => s + (c.advanceBalance || 0), 0).toFixed(2));
    const activeCustSet = new Set(customers.map((c) => c._id));
    const credits = entries.filter((e) => e.type === "credit" && (!e.customerId || activeCustSet.has(e.customerId)));
    const payments = entries.filter((e) => e.type === "payment" && (!e.customerId || activeCustSet.has(e.customerId)));
    const totalIssuedPaise = credits.reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
    const totalRemainingPaise = credits.reduce(
      (s, e) => s + (e.remainingPaise ?? rupeesToPaise(e.remainingAmount ?? e.amount)),
      0
    );
    const totalCollectedPaise = payments.reduce((s, e) => s + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
    const settledCreditPaise = Math.min(totalIssuedPaise, Math.max(0, totalIssuedPaise - totalRemainingPaise));
    const totalCollected = paiseToRupees(totalCollectedPaise);
    const collectionRate = totalIssuedPaise > 0
      ? Math.min(100, Math.round((settledCreditPaise / totalIssuedPaise) * 100))
      : 0;
    const highRiskCount = customers.filter((c) => c.riskScore === "high").length;
    const nowMs = Date.now();
    const overdueCustomerIds = new Set(
      credits.filter((e) => e.customerId && isEntryOverdue(e, nowMs)).map((e) => e.customerId)
    );

    if (segments[1] === "summary" && method === "GET") {
      const recentActivity = [...entries]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5)
        .map((e) => {
          const cust = e.customerId ? store.customers.find((c) => c._id === e.customerId) : null;
          const name = cust?.name ?? "Cashbook";
          const avatar = name.split(" ").map((n) => n[0]).join("").toUpperCase().substring(0, 2);
          return {
            id: e._id,
            customer: name,
            avatar,
            type: e.type,
            amount: typeof e.amountPaise === "number" ? paiseToRupees(e.amountPaise) : e.amount,
            time: getRelativeTimeString(e.createdAt),
            note: e.note || (e.type === "credit" ? "Udhaar entry" : "Payment received"),
          };
        });

      return json({
        success: true,
        data: {
          totalPending,
          totalAdvance,
          totalCollected,
          collectionRate,
          highRiskCount,
          overdueCustomers: overdueCustomerIds.size,
          totalCustomers: customers.length,
          recentActivity,
        },
      });
    }

    if (segments[1] === "insights" && method === "GET") {
      const oldestOverdue = credits
        .filter((e) => e.customerId && isEntryOverdue(e, nowMs))
        .sort((a, b) => new Date(a.dueDate || a.createdAt) - new Date(b.dueDate || b.createdAt))[0];

      const aiInsights = [
        `Collection rate is ${collectionRate}% of total credit issued.`,
        "Send payment reminders on Tuesday mornings, merchants see 34% better response rates.",
        "Top 3 customers typically account for 60%+ of your outstanding balance.",
      ];
      if (oldestOverdue) {
        const cust = store.customers.find((c) => c._id === oldestOverdue.customerId);
        const days = Math.max(1, Math.round((nowMs - new Date(oldestOverdue.dueDate || oldestOverdue.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
        aiInsights.unshift(`${cust?.name || "A customer"} has been overdue for ${days} day${days !== 1 ? "s" : ""}. Follow up today.`);
      } else {
        aiInsights.unshift("All customers are current, outstanding risk is low. Great work!");
      }

      return json({
        success: true,
        data: {
          totalPending,
          totalCollected,
          collectionRate,
          overdueCustomers: overdueCustomerIds.size,
          aiInsights,
        },
      });
    }

    if (segments[1] === "business-summary" && method === "GET") {
      const todayKey = toISTDateKey(new Date());
      const weekStartKey = addDaysIST(-6, new Date());
      const monthPrefix = todayKey.slice(0, 7);
      const entryP = (e) => (typeof e.amountPaise === "number" ? Math.round(e.amountPaise) : rupeesToPaise(e.amount));
      const remP = (e) =>
        typeof e.remainingPaise === "number" ? Math.round(e.remainingPaise) : rupeesToPaise(e.remainingAmount ?? e.amount);

      const todayP = payments.filter((e) => toISTDateKey(e.createdAt) === todayKey).reduce((s, e) => s + entryP(e), 0);
      const weeklyP = payments
        .filter((e) => {
          const dk = toISTDateKey(e.createdAt);
          return dk >= weekStartKey && dk <= todayKey;
        })
        .reduce((s, e) => s + entryP(e), 0);
      const monthlyP = payments
        .filter((e) => toISTDateKey(e.createdAt).startsWith(monthPrefix))
        .reduce((s, e) => s + entryP(e), 0);

      const monthCredits = credits.filter((e) => toISTDateKey(e.createdAt).startsWith(monthPrefix));
      const monthlyIssuedP = monthCredits.reduce((s, e) => s + entryP(e), 0);
      const monthlyRemainingP = monthCredits.reduce((s, e) => s + remP(e), 0);
      const monthlySettledP = Math.min(monthlyIssuedP, Math.max(0, monthlyIssuedP - monthlyRemainingP));
      const periodCollectionRate =
        monthlyIssuedP > 0 ? Math.min(100, Math.round((monthlySettledP / monthlyIssuedP) * 100)) : 0;

      return json({
        success: true,
        data: {
          todayCollection: paiseToRupees(todayP),
          weeklyCollection: paiseToRupees(weeklyP),
          monthlyCollection: paiseToRupees(monthlyP),
          pendingAmount: totalPending,
          collectionRate: periodCollectionRate,
        },
      });
    }

    if (segments[1] === "galla-close" && segments[2] === "snapshot" && method === "POST") {
      const lockErr = requireOwnerUnlocked();
      if (lockErr) return lockErr;
      const body = await readBody(request);
      const targetDate = body?.date || toISTDateKey(new Date());
      const rawBranch = body?.branchId || request.headers.get("x-branch-id");
      let branchKey = null;
      let scopedEntries = store.entries.filter((e) => e.userId === userId && !e.deletedAt);
      if (rawBranch && rawBranch !== "all") {
        if (rawBranch === "main") {
          branchKey = null;
          scopedEntries = scopedEntries.filter((e) => !e.branchId);
        } else {
          const found = store.branches.find((b) => b._id === rawBranch && b.userId === userId && b.isActive !== false);
          if (!found) return json({ success: false, message: "Branch not found." }, 404);
          branchKey = found._id;
          scopedEntries = scopedEntries.filter((e) => e.branchId === found._id);
        }
      }
      const dayEntries = scopedEntries.filter((e) => toISTDateKey(e.createdAt) === targetDate);
      const sumByPaise = (fn) =>
        dayEntries.filter(fn).reduce((s, e) => s + (typeof e.amountPaise === "number" ? Math.round(e.amountPaise) : rupeesToPaise(e.amount)), 0);

      const rawOpening = Number(body?.openingCash ?? body?.openingFloat ?? 0);
      const openingCashPaise = Number.isFinite(rawOpening) && rawOpening > 0 ? rupeesToPaise(rawOpening) : 0;
      const cashReceivedPaise = sumByPaise((e) => e.type === "payment" && (e.paymentMode || "cash") === "cash");
      const upiReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "upi");
      const bankReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "bank");
      const otherReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "other");
      const udhaarGivenPaise = sumByPaise((e) => e.type === "credit");
      const cashbookInPaise = sumByPaise((e) => e.type === "cashbook_in");
      const cashbookOutPaise = sumByPaise((e) => e.type === "cashbook_out");
      const expectedDrawerCashPaise = openingCashPaise + cashReceivedPaise + cashbookInPaise - cashbookOutPaise;

      const rawCounted = body?.countedDrawerCash ?? body?.countedCash;
      const countedVal = rawCounted !== undefined && rawCounted !== null ? Number(rawCounted) : paiseToRupees(expectedDrawerCashPaise);
      const countedDrawerCashPaise = Number.isFinite(countedVal) ? Math.max(0, rupeesToPaise(countedVal)) : expectedDrawerCashPaise;
      const variancePaise = countedDrawerCashPaise - expectedDrawerCashPaise;
      const rawNote = body?.note ?? body?.notes;
      const note = rawNote && String(rawNote).trim() ? String(rawNote).trim().slice(0, 500) : null;

      const snapshot = {
        _id: makeId(),
        userId,
        branchId: branchKey,
        date: targetDate,
        openingCashPaise,
        openingCash: paiseToRupees(openingCashPaise),
        cashReceivedPaise,
        upiReceivedPaise,
        bankReceivedPaise,
        otherReceivedPaise,
        udhaarGivenPaise,
        cashbookInPaise,
        cashbookOutPaise,
        expectedDrawerCashPaise,
        countedDrawerCashPaise,
        variancePaise,
        countedCash: paiseToRupees(countedDrawerCashPaise),
        expectedDrawerCash: paiseToRupees(expectedDrawerCashPaise),
        variance: paiseToRupees(variancePaise),
        denominations: body?.denominations || {},
        note,
        closedBy: actor.name,
        closedAt: new Date().toISOString(),
      };
      const existingIdx = store.gallaSnapshots.findIndex(
        (s) => s.userId === userId && s.date === targetDate && (s.branchId || null) === branchKey
      );
      if (existingIdx >= 0) store.gallaSnapshots[existingIdx] = snapshot;
      else store.gallaSnapshots.push(snapshot);
      return json({ success: true, data: snapshot }, 201);
    }

    if (segments[1] === "galla-close" && method === "GET") {
      const lockErr = requireOwnerUnlocked();
      if (lockErr) return lockErr;
      const targetDate = url.searchParams.get("date") || toISTDateKey(new Date());
      const rawBranch = url.searchParams.get("branchId") || request.headers.get("x-branch-id");
      let branchKey = null;
      let branchLabel = "all";
      let scopedEntries = store.entries.filter((e) => e.userId === userId && !e.deletedAt);
      if (rawBranch && rawBranch !== "all") {
        if (rawBranch === "main") {
          branchKey = null;
          branchLabel = "main";
          scopedEntries = scopedEntries.filter((e) => !e.branchId);
        } else {
          const found = store.branches.find((b) => b._id === rawBranch && b.userId === userId && b.isActive !== false);
          if (!found) return json({ success: false, message: "Branch not found." }, 404);
          branchKey = found._id;
          branchLabel = found._id;
          scopedEntries = scopedEntries.filter((e) => e.branchId === found._id);
        }
      }
      const dayEntries = scopedEntries
        .filter((e) => toISTDateKey(e.createdAt) === targetDate)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const sumByPaise = (fn) =>
        dayEntries.filter(fn).reduce((s, e) => s + (typeof e.amountPaise === "number" ? Math.round(e.amountPaise) : rupeesToPaise(e.amount)), 0);
      const cashReceivedPaise = sumByPaise((e) => e.type === "payment" && (e.paymentMode || "cash") === "cash");
      const upiReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "upi");
      const bankReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "bank");
      const otherReceivedPaise = sumByPaise((e) => e.type === "payment" && e.paymentMode === "other");
      const udhaarGivenPaise = sumByPaise((e) => e.type === "credit");
      const cashbookInPaise = sumByPaise((e) => e.type === "cashbook_in");
      const cashbookOutPaise = sumByPaise((e) => e.type === "cashbook_out");
      const snapshot =
        store.gallaSnapshots.find((s) => s.userId === userId && s.date === targetDate && (s.branchId || null) === branchKey) || null;
      const openingCashPaise =
        typeof snapshot?.openingCashPaise === "number"
          ? Math.round(snapshot.openingCashPaise)
          : rupeesToPaise(snapshot?.openingCash || 0);
      const expectedDrawerCashPaise = openingCashPaise + cashReceivedPaise + cashbookInPaise - cashbookOutPaise;

      return json({
        success: true,
        data: {
          date: targetDate,
          branchId: branchLabel,
          openingCash: paiseToRupees(openingCashPaise),
          cashReceived: paiseToRupees(cashReceivedPaise),
          upiReceived: paiseToRupees(upiReceivedPaise),
          bankReceived: paiseToRupees(bankReceivedPaise),
          otherReceived: paiseToRupees(otherReceivedPaise),
          udhaarGiven: paiseToRupees(udhaarGivenPaise),
          creditGiven: paiseToRupees(udhaarGivenPaise),
          cashbookIn: paiseToRupees(cashbookInPaise),
          cashbookOut: paiseToRupees(cashbookOutPaise),
          expectedDrawerCash: paiseToRupees(expectedDrawerCashPaise),
          totalCollected: paiseToRupees(cashReceivedPaise + upiReceivedPaise + bankReceivedPaise + otherReceivedPaise),
          count: dayEntries.length,
          snapshot,
          entries: dayEntries.map(populateEntry),
        },
      });
    }
  }

  // ── /api/insights ──────────────────────────────────────────────────────
  if (segments[0] === "insights" && method === "GET") {
    const lockErr = requireOwnerUnlocked();
    if (lockErr) return lockErr;
    const RISK_ORDER = { high: 3, medium: 2, low: 1 };
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
    for (const c of customers) {
      c.totalOwed = selfHealCustomerBalances(c._id);
      calculateRisk(c._id);
    }
    const topRiskCustomers = [...customers]
      .sort((a, b) => RISK_ORDER[b.riskScore] - RISK_ORDER[a.riskScore] || b.totalOwed - a.totalOwed)
      .slice(0, 5)
      .map((c) => ({ name: c.name, amount: c.totalOwed, riskScore: c.riskScore }));
    const totalOutstanding = parseFloat(customers.reduce((s, c) => s + (c.totalOwed || 0), 0).toFixed(2));
    const settledCredits = store.entries.filter(
      (e) => e.userId === userId && !e.deletedAt && e.type === "credit" && e.status === "paid" && e.dueDate
    );
    const avgPaymentDelay =
      settledCredits.length > 0
        ? parseFloat(
            (
              settledCredits.reduce((s, e) => {
                const paidMs = new Date(e.settledAt || e.updatedAt || Date.now()).getTime();
                const dueMs = new Date(e.dueDate).getTime();
                return s + Math.max(0, (paidMs - dueMs) / 86_400_000);
              }, 0) / settledCredits.length
            ).toFixed(1)
          )
        : null;
    return json({
      success: true,
      data: { topRiskCustomers, totalOutstanding, avgPaymentDelay, delaySampleSize: settledCredits.length },
    });
  }

  // ── /api/reminders ─────────────────────────────────────────────────────
  if (segments[0] === "reminders") {
    const myCustomerIds = new Set(
      store.customers.filter((c) => c.userId === userId).map((c) => c._id)
    );

    if (segments[1] === "send" && method === "POST") {
      const { customerId, entryId, tone = "polite", language, message } = await readBody(request);
      const customer = store.customers.find((c) => c._id === customerId && c.userId === userId);
      if (!customer) return json({ success: false, message: "Customer not found or access denied." }, 404);
      customer.totalOwed = selfHealCustomerBalances(customer._id);
      const entry = entryId
        ? store.entries.find((e) => e._id === entryId && e.userId === userId && e.customerId === customer._id && !e.deletedAt)
        : null;
      if (entryId && !entry) {
        return json({ success: false, message: "Entry not found for this customer." }, 404);
      }
      if (entry && entry.type === "credit") {
        const remPaise = entry.remainingPaise ?? rupeesToPaise(entry.remainingAmount ?? entry.amount);
        if (entry.status === "paid" || remPaise <= 0) {
          return json(
            { success: false, code: "ENTRY_ALREADY_PAID", message: "This udhaar entry is already paid." },
            400
          );
        }
      }
      if (rupeesToPaise(customer.totalOwed || 0) <= 0) {
        return json(
          {
            success: false,
            code: "NO_PENDING_BALANCE",
            message: "Customer has ₹0 pending balance. Cannot send a payment reminder.",
          },
          400
        );
      }
      const finalMessage =
        message ||
        buildReminderMessage(
          language || user.language || "en",
          customer.name,
          entry ? entry.remainingAmount ?? entry.amount : customer.totalOwed,
          user.shopName || "Srutik",
          tone
        );
      const whatsappLink = buildWhatsAppLink(customer.phone, finalMessage);
      const now = new Date().toISOString();
      const reminder = {
        _id: makeId(),
        customerId: customer._id,
        entryId: entry?._id || null,
        message: finalMessage,
        whatsappLink,
        tone,
        type: entry ? "payment_due" : "general",
        channel: "WhatsApp",
        status: "sent",
        sentAt: now,
        createdAt: now,
        snapshot: {
          customerName: customer.name,
          customerPhone: customer.phone,
          amount: entry ? entry.amount : customer.totalOwed,
          entryType: entry ? entry.type : "general",
          entryStatus: entry ? entry.status : "pending",
        },
      };
      store.reminders.push(reminder);
      return json({ success: true, data: populateReminder(reminder) }, 201);
    }

    if (segments[1] === "customer" && segments[2] && method === "GET") {
      const list = store.reminders
        .filter((r) => r.customerId === segments[2] && myCustomerIds.has(r.customerId))
        .sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
        .map(populateReminder);
      return json({ success: true, data: list });
    }

    if (segments.length === 1 && method === "GET") {
      const filterCustId = url.searchParams.get("customerId");
      let list = store.reminders.filter((r) => myCustomerIds.has(r.customerId));
      if (filterCustId) list = list.filter((r) => r.customerId === filterCustId);
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const items = list.map(populateReminder);
      return json({
        success: true,
        data: {
          items,
          pagination: { total: items.length, page: 1, limit: 20, totalPages: Math.ceil(items.length / 20) },
        },
      });
    }

    if (segments.length === 2 && method === "DELETE") {
      const idx = store.reminders.findIndex((r) => r._id === segments[1] && myCustomerIds.has(r.customerId));
      if (idx === -1) return json({ success: false, message: "Reminder not found" }, 404);
      store.reminders.splice(idx, 1);
      return json({ success: true, message: "Reminder deleted successfully" });
    }
  }

  // ── /api/suppliers (Vyapari / Wholesaler Khata) ────────────────────────
  if (segments[0] === "suppliers") {
    const lockErr = requireOwnerUnlocked();
    if (lockErr) return lockErr;
    if (segments.length === 1 && method === "GET") {
      const items = store.suppliers
        .filter((s) => s.userId === userId && s.isActive !== false)
        .map((s) => ({ ...s, totalPayable: selfHealSupplierBalances(s._id) }))
        .sort((a, b) => b.totalPayable - a.totalPayable);
      return json({ success: true, data: { items } });
    }

    if (segments.length === 1 && method === "POST") {
      const { name, phone, category, dueDate } = await readBody(request);
      if (!name || !String(name).trim()) return json({ success: false, message: "Supplier name is required." }, 400);
      const now = new Date().toISOString();
      const sup = {
        _id: makeId(),
        userId,
        name: String(name).trim(),
        phone: phone || null,
        category: category || "Wholesale",
        totalPayable: 0,
        dueDate: dueDate || null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      store.suppliers.push(sup);
      return json({ success: true, data: sup }, 201);
    }

    const supId = segments[1];
    const supplier = store.suppliers.find((s) => s._id === supId && s.userId === userId && s.isActive !== false);
    if (!supplier) return json({ success: false, message: "Supplier not found." }, 404);

    if (segments.length === 2 && method === "GET") {
      supplier.totalPayable = selfHealSupplierBalances(supId);
      const entries = store.supplierEntries
        .filter((e) => e.supplierId === supId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return json({ success: true, data: { supplier, entries } });
    }

    if (segments.length === 3 && segments[2] === "entries" && method === "POST") {
      const { type, amount, note, paymentMode, invoiceRef } = await readBody(request);
      const num = Number(amount);
      if (!["purchase", "payment"].includes(type)) {
        return json({ success: false, message: "type must be purchase or payment." }, 400);
      }
      if (!num || isNaN(num) || num <= 0) {
        return json({ success: false, message: "amount must be positive." }, 400);
      }
      const now = new Date().toISOString();
      const supPaise = rupeesToPaise(num);
      const entry = {
        _id: makeId(),
        userId,
        supplierId: supId,
        type,
        amount: paiseToRupees(supPaise),
        amountPaise: supPaise,
        note: note || (type === "purchase" ? "Stock purchase bill" : "Supplier payment"),
        paymentMode: type === "payment" ? paymentMode || "bank" : null,
        invoiceRef: invoiceRef || null,
        recordedBy: actor.name,
        createdAt: now,
      };
      store.supplierEntries.push(entry);
      supplier.totalPayable = selfHealSupplierBalances(supId);
      return json({ success: true, data: { entry, supplier } }, 201);
    }

    if (segments.length === 2 && method === "PATCH") {
      const body = await readBody(request);
      if (body.name !== undefined) {
        if (!String(body.name).trim()) return json({ success: false, message: "Supplier name is required." }, 400);
        supplier.name = String(body.name).trim().slice(0, 120);
      }
      if (body.phone !== undefined) {
        if (body.phone && String(body.phone).trim()) {
          const normalized = normalizeIndianPhone10(body.phone);
          if (!normalized) return json({ success: false, message: "Enter a valid 10-digit Indian mobile number." }, 400);
          supplier.phone = normalized;
        } else {
          supplier.phone = null;
        }
      }
      if (body.category !== undefined) supplier.category = String(body.category).trim().slice(0, 60) || "Wholesale";
      if (body.dueDate !== undefined) supplier.dueDate = body.dueDate || null;
      supplier.updatedAt = new Date().toISOString();
      return json({ success: true, data: supplier });
    }

    if (segments.length === 2 && method === "DELETE") {
      supplier.isActive = false;
      return json({ success: true, message: "Supplier archived." });
    }
  }

  // ── /api/catalog (Rate Book, Barcode / QR & Expiry Tracking) ───────────
  if (segments[0] === "catalog") {
    if (segments.length === 1 && method === "GET") {
      const { branch: activeBranch, error: branchErr } = resolveBranchScope(request, store, userId);
      if (branchErr) return branchErr;
      const items = store.catalog
        .filter((i) => i.userId === userId && matchBranch(i, activeBranch))
        .sort((a, b) => a.name.localeCompare(b.name));
      return json({ success: true, data: { items } });
    }
    if (segments[1] === "by-barcode" && segments[2] && method === "GET") {
      const code = decodeURIComponent(segments[2]).trim().toLowerCase();
      const item = store.catalog.find(
        (i) => i.userId === userId && i.barcode && String(i.barcode).trim().toLowerCase() === code
      );
      if (!item) return json({ success: false, message: "No item found for this barcode." }, 404);
      return json({ success: true, data: item });
    }
    if (segments.length === 1 && method === "POST") {
      const {
        name, rate, unit = "pcs", stockQty = 10, lowStockThreshold = 5, category = "General",
        barcode = null, batchNo = null, expiryDate = null, expiryAlertDays = 30, branchId = null,
      } = await readBody(request);
      if (!name || !String(name).trim() || !Number(rate)) {
        return json({ success: false, message: "Item name and rate are required." }, 400);
      }
      const { branch: resolvedBranch, error: branchErr } = resolveBranchScope(request, store, userId, branchId);
      if (branchErr) return branchErr;
      const cleanExpiry = expiryDate && ISO_DATE_ONLY_RE.test(String(expiryDate).trim()) ? String(expiryDate).trim() : null;
      const item = {
        _id: makeId(),
        userId,
        branchId: branchIdForCreate(resolvedBranch),
        name: String(name).trim(),
        rate: Number(rate),
        unit: String(unit).trim() || "pcs",
        stockQty: Math.max(0, Number(stockQty) || 0),
        lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 5),
        category: String(category).trim() || "General",
        barcode: barcode && String(barcode).trim() ? String(barcode).trim().slice(0, 80) : null,
        batchNo: batchNo && String(batchNo).trim() ? String(batchNo).trim().slice(0, 40) : null,
        expiryDate: cleanExpiry,
        expiryAlertDays: Math.max(1, Math.min(365, parseInt(expiryAlertDays, 10) || 30)),
        updatedAt: new Date().toISOString(),
      };
      store.catalog.push(item);
      return json({ success: true, data: item }, 201);
    }
    const item = store.catalog.find((i) => i._id === segments[1] && i.userId === userId);
    if (!item) return json({ success: false, message: "Catalog item not found." }, 404);
    if (method === "PATCH") {
      const body = await readBody(request);
      if (body.name !== undefined) {
        const cleanName = String(body.name).trim().slice(0, 120);
        if (!cleanName) return json({ success: false, message: "Item name cannot be empty." }, 400);
        item.name = cleanName;
      }
      if (body.rate !== undefined) {
        const nextRate = Number(body.rate);
        if (!Number.isFinite(nextRate) || nextRate <= 0) {
          return json({ success: false, message: "Rate must be a positive number." }, 400);
        }
        item.rate = nextRate;
      }
      if (body.unit !== undefined) item.unit = String(body.unit).trim() || "pcs";
      if (body.category !== undefined) item.category = String(body.category).trim() || "General";
      if (body.stockQty !== undefined) {
        const nextQty = Number(body.stockQty);
        if (!Number.isFinite(nextQty)) return json({ success: false, message: "Invalid stock quantity." }, 400);
        item.stockQty = Math.max(0, nextQty);
      }
      if (body.stockDelta !== undefined) {
        const delta = Number(body.stockDelta);
        if (!Number.isFinite(delta)) return json({ success: false, message: "Invalid stock change." }, 400);
        item.stockQty = Math.max(0, Number(item.stockQty || 0) + delta);
      }
      if (body.lowStockThreshold !== undefined) item.lowStockThreshold = Math.max(0, Number(body.lowStockThreshold) || 0);
      if (body.barcode !== undefined) item.barcode = body.barcode && String(body.barcode).trim() ? String(body.barcode).trim().slice(0, 80) : null;
      if (body.batchNo !== undefined) item.batchNo = body.batchNo && String(body.batchNo).trim() ? String(body.batchNo).trim().slice(0, 40) : null;
      if (body.expiryDate !== undefined) {
        item.expiryDate = body.expiryDate && ISO_DATE_ONLY_RE.test(String(body.expiryDate).trim()) ? String(body.expiryDate).trim() : null;
      }
      if (body.expiryAlertDays !== undefined) {
        item.expiryAlertDays = Math.max(1, Math.min(365, parseInt(body.expiryAlertDays, 10) || 30));
      }
      item.updatedAt = new Date().toISOString();
      return json({ success: true, data: item });
    }
    if (method === "DELETE") {
      const idx = store.catalog.findIndex((i) => i._id === item._id);
      if (idx !== -1) store.catalog.splice(idx, 1);
      return json({ success: true, message: "Catalog item removed." });
    }
  }

  // ── /api/branches (Multi-Shop / Branch Switcher & Combined Cashflow) ───
  if (segments[0] === "branches") {
    if (segments.length === 1 && method === "GET") {
      const dateKey = url.searchParams.get("date") || toISTDateKey(new Date());
      const userCustomers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
      const dayEntries = store.entries.filter((e) => e.userId === userId && !e.deletedAt && toISTDateKey(e.createdAt) === dateKey);
      const savedBranches = store.branches.filter((b) => b.userId === userId && b.isActive !== false);

      const computeStats = (bId) => {
        const match = (doc) => (bId === "main" ? !doc.branchId : doc.branchId === bId);
        const bCusts = userCustomers.filter(match);
        const bEntries = dayEntries.filter(match);
        const sum = (fn) => bEntries.filter(fn).reduce((s, e) => s + Number(e.amount || 0), 0);
        const todayCashIn =
          sum((e) => e.type === "payment" && ((e.paymentMethod || e.paymentMode || "cash") === "cash")) +
          sum((e) => e.type === "cashbook_in");
        const todayDigitalIn = sum((e) => e.type === "payment" && ["upi", "bank"].includes(e.paymentMethod || e.paymentMode));
        const todayExpense = sum((e) => e.type === "cashbook_out");
        const todayUdhaar = sum((e) => e.type === "credit");
        const receivable = bCusts.reduce((s, c) => s + Number(c.totalOwed || 0), 0);
        const galla = store.gallaSnapshots.find(
          (g) => g.userId === userId && g.date === dateKey && (bId === "main" ? !g.branchId : g.branchId === bId)
        );
        return {
          customerCount: bCusts.length,
          receivable,
          todayCashIn,
          todayDigitalIn,
          todayExpense,
          todayUdhaar,
          gallaClosed: Boolean(galla),
          gallaCounted: galla ? Number(galla.countedCash || 0) : null,
          gallaVariance: galla ? Number(galla.variance || 0) : null,
        };
      };

      const branches = [
        {
          _id: "main",
          name: user.shopName || "Main Shop",
          address: null,
          phone: user.phone || null,
          upiId: user.upiId || null,
          businessType: user.businessType || null,
          businessCategory: user.businessCategory || null,
          businessSubcategory: user.businessSubcategory || null,
          isDefault: true,
          stats: computeStats("main"),
        },
        ...savedBranches.map((b) => ({ ...b, isDefault: false, stats: computeStats(b._id) })),
      ];

      const combined = branches.reduce(
        (acc, b) => ({
          customerCount: acc.customerCount + b.stats.customerCount,
          receivable: acc.receivable + b.stats.receivable,
          todayCashIn: acc.todayCashIn + b.stats.todayCashIn,
          todayDigitalIn: acc.todayDigitalIn + b.stats.todayDigitalIn,
          todayExpense: acc.todayExpense + b.stats.todayExpense,
          todayUdhaar: acc.todayUdhaar + b.stats.todayUdhaar,
          closedGallas: acc.closedGallas + (b.stats.gallaClosed ? 1 : 0),
        }),
        { customerCount: 0, receivable: 0, todayCashIn: 0, todayDigitalIn: 0, todayExpense: 0, todayUdhaar: 0, closedGallas: 0 }
      );

      return json({ success: true, data: { dateKey, branches, combined } });
    }

    if (segments.length === 1 && method === "POST") {
      if (actor.role !== "owner") {
        return json({ success: false, message: "Only the shop owner can add branches." }, 403);
      }
      const {
        name,
        address = null,
        phone = null,
        upiId = null,
        businessType = null,
        businessCategory = null,
        businessSubcategory = null,
      } = await readBody(request);
      if (!name || !String(name).trim()) return json({ success: false, message: "Branch name is required." }, 400);
      const branch = {
        _id: makeId(),
        userId,
        name: String(name).trim().slice(0, 120),
        address: address ? String(address).trim().slice(0, 240) : null,
        phone: phone ? normalizeIndianPhone10(phone) || String(phone).trim() : null,
        upiId: upiId && String(upiId).trim() ? String(upiId).trim() : null,
        businessType: businessType ? String(businessType).trim().slice(0, 60) : null,
        businessCategory: businessCategory ? String(businessCategory).trim().slice(0, 60) : null,
        businessSubcategory: businessSubcategory ? String(businessSubcategory).trim().slice(0, 80) : null,
        isDefault: false,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      store.branches.push(branch);
      return json({ success: true, data: branch }, 201);
    }

    const branchId = segments[1];
    const branch = store.branches.find((b) => b._id === branchId && b.userId === userId && b.isActive !== false);
    if (!branch) return json({ success: false, message: "Branch not found." }, 404);

    if (segments.length === 2 && method === "PATCH") {
      if (actor.role !== "owner") return json({ success: false, message: "Only the shop owner can edit branches." }, 403);
      const { name, address, phone, upiId, businessType, businessCategory, businessSubcategory } = await readBody(request);
      if (name !== undefined && String(name).trim()) branch.name = String(name).trim().slice(0, 120);
      if (address !== undefined) branch.address = address ? String(address).trim().slice(0, 240) : null;
      if (phone !== undefined) branch.phone = phone ? normalizeIndianPhone10(phone) || String(phone).trim() : null;
      if (upiId !== undefined) branch.upiId = upiId && String(upiId).trim() ? String(upiId).trim() : null;
      if (businessType !== undefined) branch.businessType = businessType ? String(businessType).trim().slice(0, 60) : null;
      if (businessCategory !== undefined) {
        branch.businessCategory = businessCategory ? String(businessCategory).trim().slice(0, 60) : null;
      }
      if (businessSubcategory !== undefined) {
        branch.businessSubcategory = businessSubcategory ? String(businessSubcategory).trim().slice(0, 80) : null;
      }
      return json({ success: true, data: branch });
    }

    if (segments.length === 2 && method === "DELETE") {
      if (actor.role !== "owner") return json({ success: false, message: "Only the shop owner can remove branches." }, 403);
      branch.isActive = false;
      return json({ success: true, message: "Branch archived." });
    }
  }

  // ── /api/subscriptions (Daily Milk / Water / Tiffin Passbooks) ─────────
  if (segments[0] === "subscriptions") {
    if (segments.length === 1 && method === "GET") {
      const items = store.subscriptions.filter((s) => s.userId === userId);
      return json({ success: true, data: { items } });
    }
    if (segments.length === 1 && method === "POST") {
      const { customerId, customerName, itemName, dailyRate, unitLabel = "1 Unit" } = await readBody(request);
      let cust = customerId ? store.customers.find((c) => c._id === customerId && c.userId === userId) : null;
      if (!cust && customerName) {
        cust = store.customers.find((c) => c.userId === userId && c.name.toLowerCase() === String(customerName).trim().toLowerCase());
      }
      if (!cust) return json({ success: false, message: "Valid customer required." }, 400);
      if (!itemName || !Number(dailyRate)) return json({ success: false, message: "itemName and dailyRate required." }, 400);
      const sub = {
        _id: makeId(),
        userId,
        customerId: cust._id,
        customerName: cust.name,
        itemName: String(itemName).trim(),
        dailyRate: Number(dailyRate),
        unitLabel,
        status: "active",
        deliveryLog: {},
        billedAmount: 0,
        createdAt: new Date().toISOString(),
      };
      store.subscriptions.push(sub);
      return json({ success: true, data: sub }, 201);
    }

    const sub = store.subscriptions.find((s) => s._id === segments[1] && s.userId === userId);
    if (!sub) return json({ success: false, message: "Subscription passbook not found." }, 404);

    if (segments[2] === "toggle-day" && method === "POST") {
      const { date, state } = await readBody(request);
      const rawDate = date;
      const dayKey = typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())
        ? rawDate.trim()
        : toISTDateKey(new Date());
      const current = sub.deliveryLog[dayKey];
      const nextState = state === "delivered" || state === "paused"
        ? state
        : (current === "delivered" ? "paused" : "delivered");
      sub.deliveryLog[dayKey] = nextState;
      return json({ success: true, data: sub });
    }

    if (segments[2] === "bill" && method === "POST") {
      const deliveredDays = Object.values(sub.deliveryLog || {}).filter((v) => v === "delivered").length;
      if (deliveredDays === 0) return json({ success: false, message: "No delivered days to bill yet." }, 400);
      const billAmt = deliveredDays * Number(sub.dailyRate || 0);
      const billPaise = rupeesToPaise(billAmt);
      const now = new Date().toISOString();
      const entry = {
        _id: makeId(),
        userId,
        customerId: sub.customerId,
        amount: paiseToRupees(billPaise),
        amountPaise: billPaise,
        remainingAmount: paiseToRupees(billPaise),
        remainingPaise: billPaise,
        type: "credit",
        paymentMode: null,
        status: "pending",
        dueDate: null,
        note: `${sub.itemName} (${deliveredDays} days passbook bill)`,
        recordedBy: actor.name,
        deletedAt: null,
        history: [],
        createdAt: now,
        updatedAt: now,
      };
      store.entries.push(entry);
      selfHealCustomerBalances(sub.customerId);
      calculateRisk(sub.customerId);
      sub.billedAmount = Number(sub.billedAmount || 0) + billAmt;
      sub.deliveryLog = {};
      return json({ success: true, data: { subscription: sub, entry: populateEntry(entry), billedAmount: billAmt } });
    }

    if (segments.length === 2 && method === "DELETE") {
      const idx = store.subscriptions.findIndex((s) => s._id === sub._id);
      if (idx !== -1) store.subscriptions.splice(idx, 1);
      return json({ success: true, message: "Subscription removed." });
    }
  }

  // ── /api/staff (Munim / Counter Desk Mode) ──────────────────────────────
  if (segments[0] === "staff") {
    if (segments.length === 1 && method === "GET") {
      const items = store.staffMembers
        .filter((s) => s.userId === userId)
        .map(({ pinHash, ...safe }) => safe);
      return json({ success: true, data: { items } });
    }
    if (segments.length === 1 && method === "POST") {
      if (actor.role !== "owner") {
        return json({ success: false, message: "Only the shop owner can add staff members." }, 403);
      }
      const { name, role = "munim", pin } = await readBody(request);
      if (!name || !String(name).trim()) return json({ success: false, message: "Staff name required." }, 400);
      const pinStr = pin ? String(pin).trim() : null;
      if (pinStr && !/^\d{4,6}$/.test(pinStr)) {
        return json({ success: false, message: "Staff PIN must be 4 to 6 digits." }, 400);
      }
      const member = {
        _id: makeId(),
        userId,
        name: String(name).trim(),
        role: role === "owner" ? "owner" : "munim",
        pinHash: pinStr ? hashSecret(pinStr) : null,
        active: true,
      };
      store.staffMembers.push(member);
      const { pinHash, ...safe } = member;
      return json({ success: true, data: safe }, 201);
    }
    if (segments.length === 2 && method === "DELETE") {
      if (actor.role !== "owner") {
        return json({ success: false, message: "Only the shop owner can remove staff members." }, 403);
      }
      const idx = store.staffMembers.findIndex((s) => s._id === segments[1] && s.userId === userId && s.role !== "owner");
      if (idx === -1) return json({ success: false, message: "Cannot delete primary owner or missing staff." }, 400);
      store.staffMembers.splice(idx, 1);
      return json({ success: true, message: "Staff removed." });
    }
  }

  // ── /api/ml/overview ─────────────────────────────────────────────────────
  if (segments[0] === "ml" && segments[1] === "overview" && method === "GET") {
    const lockErr = requireOwnerUnlocked();
    if (lockErr) return lockErr;
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
    const entries = store.entries.filter((e) => e.userId === userId && !e.deletedAt);
    for (const c of customers) {
      c.totalOwed = selfHealCustomerBalances(c._id);
      calculateRisk(c._id);
    }
    const overview = buildMLOverview({ customers, entries });
    return json({ success: true, data: overview });
  }

  // ── /api/ai/chat & /api/slm/chat (Srutik AI Assistant) ───────────────────
  if ((segments[0] === "ai" || segments[0] === "slm") && segments[1] === "chat" && method === "POST") {
    const body = await readBody(request);
    const queryText = String(body?.query || body?.message || body?.prompt || "").trim();
    const language = body?.language;
    if (!queryText) {
      return json({ success: false, message: "query is required." }, 400);
    }
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
    const entries = store.entries.filter((e) => e.userId === userId && !e.deletedAt);
    for (const c of customers) {
      c.totalOwed = selfHealCustomerBalances(c._id);
      calculateRisk(c._id);
    }
    const suppliers = store.suppliers.filter((s) => s.userId === userId && s.isActive !== false);
    for (const s of suppliers) selfHealSupplierBalances(s._id);
    const catalog = store.catalog.filter((i) => i.userId === userId);
    const subscriptions = store.subscriptions.filter((s) => s.userId === userId);

    const rawPreParsed = body?.parsedVoice;
    const hasValidPreParsed =
      rawPreParsed &&
      typeof rawPreParsed === "object" &&
      !Array.isArray(rawPreParsed) &&
      (typeof rawPreParsed.isQuery === "boolean" ||
        typeof rawPreParsed.amount === "number" ||
        typeof rawPreParsed.type === "string");
    const parsedVoice = hasValidPreParsed
      ? {
          customerName: rawPreParsed.customerName ? String(rawPreParsed.customerName).trim().slice(0, 120) : null,
          amount: Number.isFinite(Number(rawPreParsed.amount)) && Number(rawPreParsed.amount) > 0 ? Number(rawPreParsed.amount) : null,
          type: ["credit", "payment", "cashbook_in", "cashbook_out"].includes(rawPreParsed.type) ? rawPreParsed.type : null,
          isCashbook: Boolean(rawPreParsed.isCashbook),
          isQuery: Boolean(rawPreParsed.isQuery),
          isSupplierIntent: Boolean(rawPreParsed.isSupplierIntent),
          transactionDate: rawPreParsed.transactionDate || null,
          dueDate: rawPreParsed.dueDate || null,
          note: rawPreParsed.note ? String(rawPreParsed.note).trim().slice(0, 500) : null,
          raw: queryText,
        }
      : await enhanceVoiceParseWithAI(queryText, userId);

    const storeContext = { user, customers, entries, suppliers, catalog, subscriptions };
    const baseReply = runSrutikAI({
      query: queryText,
      parsedVoice,
      preferredLang: language || user.language || "en",
      storeContext,
    });
    const enhanced = await enhanceChatReplyWithAI({
      query: queryText,
      baseReply,
      storeContext,
      parsedVoice,
    });
    return json({ success: true, data: enhanced });
  }

  // ── /api/bills/scan (Multimodal Multilingual Bill OCR + Math Check) ──────
  if (segments[0] === "bills" && segments[1] === "scan" && method === "POST") {
    const body = await readBody(request);
    try {
      const result = await scanBillWithAI({
        imageBase64: body?.imageBase64 || null,
        mimeType: body?.mimeType || "image/jpeg",
        rawText: body?.rawText || "",
      });
      return json({ success: true, data: result });
    } catch (err) {
      return json(
        {
          success: false,
          message: err?.message || "Could not read the bill photo. Please try a clearer image.",
        },
        err?.status || 500
      );
    }
  }

  // ── /api/reports/eod-digest (One-Tap Evening Shop WhatsApp Summary) ──────
  if (segments[0] === "reports" && segments[1] === "eod-digest" && method === "GET") {
    const lockErr = requireOwnerUnlocked();
    if (lockErr) return lockErr;
    const targetDate = url.searchParams.get("date") || toISTDateKey(new Date());
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
    const entries = store.entries.filter((e) => e.userId === userId && !e.deletedAt);
    const suppliers = store.suppliers.filter((s) => s.userId === userId && s.isActive !== false);
    for (const c of customers) selfHealCustomerBalances(c._id);
    for (const s of suppliers) selfHealSupplierBalances(s._id);

    const dayEntries = entries.filter((e) => toISTDateKey(e.createdAt) === targetDate);
    const sum = (fn) => dayEntries.filter(fn).reduce((acc, e) => acc + Number(e.amount || 0), 0);
    const cash = sum((e) => e.type === "payment" && (e.paymentMode || "cash") === "cash");
    const upi = sum((e) => e.type === "payment" && e.paymentMode === "upi");
    const bank = sum((e) => e.type === "payment" && e.paymentMode === "bank");
    const sales = sum((e) => e.type === "cashbook_in");
    const expense = sum((e) => e.type === "cashbook_out");
    const udhaar = sum((e) => e.type === "credit");
    const totalPending = customers.reduce((s, c) => s + Number(c.totalOwed || 0), 0);
    const totalPayable = suppliers.reduce((s, sp) => s + Number(sp.totalPayable || 0), 0);
    const tomorrow = addDaysIST(1, targetDate);
    const promises = customers.filter((c) => c.promiseDate === targetDate || c.promiseDate === tomorrow);
    const ml = buildMLOverview({ customers, entries });

    const digestText = [
      `*${user.shopName || "Srutik Store"}: Evening Shop Report (${targetDate})*`,
      `────────────────────`,
      `Cash Collected: ₹${(cash + sales).toLocaleString("en-IN")}`,
      `UPI + Bank: ₹${(upi + bank).toLocaleString("en-IN")}`,
      `Shop Expenses: ₹${expense.toLocaleString("en-IN")}`,
      `Udhaar Given Today: ₹${udhaar.toLocaleString("en-IN")}`,
      ``,
      `*Shop Balances*`,
      `• To Collect (Customers): ₹${totalPending.toLocaleString("en-IN")}`,
      `• To Pay (Suppliers): ₹${totalPayable.toLocaleString("en-IN")}`,
      `• Expected Collection (Next 7 Days): ₹${ml.cashflow7d.predictedInflowTotal.toLocaleString("en-IN")}`,
      promises.length ? `\n*Follow-ups Due*: ${promises.map((p) => `${p.name} (₹${Number(p.totalOwed || 0).toLocaleString("en-IN")})`).join(", ")}` : "",
      `\nSent via Srutik Digital Khata`,
    ]
      .filter(Boolean)
      .join("\n");

    return json({
      success: true,
      data: {
        date: targetDate,
        digestText,
        message: digestText,
        whatsappUrl: buildWhatsAppLink(user.phone, digestText),
        stats: { cash, upi, bank, sales, expense, udhaar, totalPending, totalPayable, predicted7d: ml.cashflow7d.predictedInflowTotal },
      },
    });
  }

  return json({ success: false, message: "Route not found" }, 404);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
