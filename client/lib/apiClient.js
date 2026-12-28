/**
 * apiClient.js
 *
 * Fetch wrapper for all Srutik backend API calls.
 * Security & reliability guarantees:
 *   - Never sends untrusted client-controlled role headers (x-srutik-actor removed).
 *   - Preserves HTTP status and distinguishes genuine network errors from 4xx/5xx errors.
 *   - Sends Idempotency-Key header when provided for safe offline sync retries.
 */

const getApiUrl = () => {
  if (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL) {
    const url = process.env.NEXT_PUBLIC_API_URL;
    return url.endsWith("/api") ? url : `${url}/api`;
  }
  return "/api";
};

const BASE_URL = getApiUrl();

const GET_CACHE_TTL_MS = 10_000;
const responseCache = new Map();
const inFlightGets = new Map();

// Strictly in-memory Owner Desk unlock token (never persisted to localStorage)
let ownerUnlockToken = null;

export function setOwnerUnlockToken(nextToken) {
  ownerUnlockToken = nextToken && typeof nextToken === "string" ? nextToken : null;
  responseCache.clear();
}

export function getOwnerUnlockToken() {
  return ownerUnlockToken;
}

export function clearApiCache() {
  responseCache.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("srutik:ledger-updated", () => {
    responseCache.clear();
  });
}

const RETRYABLE_AUTH_ENDPOINTS = new Set([
  "/auth/verify-token",
  "/auth/complete-onboarding",
  "/auth/owner-lock/verify",
]);
let warmUpPromise = null;

async function request(endpoint, options = {}) {
  const {
    silent = false,
    idempotencyKey = null,
    bypassCache = false,
    timeoutMs = null,
    maxAttempts: maxAttemptsOverride = null,
    ...fetchOptions
  } = options;
  const method = (fetchOptions.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const url = `${BASE_URL}${endpoint}`;

  let token = null;
  let activeBranchId = "all";
  if (typeof window !== "undefined") {
    token = localStorage.getItem("srutik_token");
    activeBranchId = localStorage.getItem("srutik_active_branch_id") || "all";
  }

  // Mutations invalidate cached reads so UI always stays fresh after writes
  if (!isGet) {
    responseCache.clear();
  }

  const cacheKey = isGet ? `${token || "anon"}:${activeBranchId}:${endpoint}` : null;
  const canCache = isGet && !bypassCache && !endpoint.startsWith("/auth/") && !endpoint.startsWith("/health");

  if (canCache) {
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < GET_CACHE_TTL_MS) {
      return cached.data;
    }
    if (inFlightGets.has(cacheKey)) {
      return inFlightGets.get(cacheKey);
    }
  }

  const headers = {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...fetchOptions.headers,
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (ownerUnlockToken && !headers["X-Owner-Unlock-Token"]) {
    headers["X-Owner-Unlock-Token"] = ownerUnlockToken;
  }
  if (activeBranchId && activeBranchId !== "all" && !headers["X-Branch-Id"]) {
    headers["X-Branch-Id"] = activeBranchId;
  }
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const effectiveTimeoutMs =
    typeof timeoutMs === "number" && timeoutMs > 0
      ? timeoutMs
      : endpoint.startsWith("/auth/me")
      ? 10_000
      : endpoint.startsWith("/auth/verify-token")
      ? 36_000
      : endpoint.startsWith("/health")
      ? 6_000
      : endpoint.startsWith("/voice/")
      ? 12_000
      : endpoint.startsWith("/ai/") || endpoint.startsWith("/slm/")
      ? 18_000
      : isGet
      ? 20_000
      : 52_000;

  const exec = (async () => {
    try {
      const canRetryTransient =
        isGet ||
        method === "HEAD" ||
        RETRYABLE_AUTH_ENDPOINTS.has(endpoint) ||
        Boolean(idempotencyKey);
      const maxAttempts =
        typeof maxAttemptsOverride === "number" && maxAttemptsOverride >= 1
          ? maxAttemptsOverride
          : canRetryTransient
          ? endpoint === "/auth/verify-token"
            ? 2
            : RETRYABLE_AUTH_ENDPOINTS.has(endpoint)
            ? 3
            : 2
          : 1;
      let response;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const attemptStart = Date.now();
        let controller = null;
        let timeoutHandle = null;
        if (typeof AbortController !== "undefined" && !fetchOptions.signal) {
          controller = new AbortController();
          timeoutHandle = setTimeout(() => controller.abort(), effectiveTimeoutMs);
        }
        try {
          response = await fetch(url, {
            ...fetchOptions,
            credentials: "same-origin",
            headers,
            ...(controller ? { signal: controller.signal } : {}),
          });
        } catch (networkErr) {
          if (timeoutHandle) clearTimeout(timeoutHandle);
          const elapsed = Date.now() - attemptStart;
          const isTimeout = networkErr?.name === "AbortError" || networkErr?.name === "TimeoutError";
          if (attempt < maxAttempts && !isTimeout && elapsed < 8_000) {
            await new Promise((r) => setTimeout(r, Math.min(2_500, 1_200 * attempt)));
            continue;
          }
          const err = new Error(
            isTimeout
              ? "Server took too long to respond. Please try again."
              : networkErr?.message || "Network unavailable. Please check your connection."
          );
          err.isNetworkError = true;
          err.isTimeout = isTimeout;
          err.status = 0;
          if (!silent) {
            console.error(`[API network] ${endpoint} →`, err.message);
          }
          throw err;
        }
        if (timeoutHandle) clearTimeout(timeoutHandle);

        const elapsed = Date.now() - attemptStart;
        if ([502, 503, 504].includes(response.status) && attempt < maxAttempts && elapsed < 12_000) {
          const clone = response.clone();
          const errPayload = await clone.json().catch(() => null);
          if (errPayload?.code === "UPSTREAM_WAKING") {
            break;
          }
          await new Promise((r) => setTimeout(r, Math.min(2_500, 1_200 * attempt)));
          continue;
        }
        break;
      }

      let result = {};
      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok) {
        const err = new Error(result.message || `Request failed (HTTP ${response.status})`);
        err.status = response.status;
        err.code = result.code || null;
        err.isNetworkError = false;
        err.data = result;
        if (response.status === 401) {
          ownerUnlockToken = null;
          responseCache.clear();
          if (typeof window !== "undefined" && token && !endpoint.startsWith("/auth/verify-token")) {
            window.dispatchEvent(new CustomEvent("srutik:unauthorized"));
          }
        } else if (response.status === 403 && result?.code === "OWNER_LOCKED") {
          ownerUnlockToken = null;
          responseCache.clear();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("srutik:owner-locked"));
          }
        } else if (!silent) {
          const codeTag = err.code ? ` (${err.code})` : "";
          console.error(`[API ${response.status}${codeTag}] ${endpoint} →`, err.message);
        }
        throw err;
      }

      if (canCache && result?.success !== false) {
        responseCache.set(cacheKey, { data: result, ts: Date.now() });
      }
      return result;
    } finally {
      if (canCache) {
        inFlightGets.delete(cacheKey);
      }
    }
  })();

  if (canCache) {
    inFlightGets.set(cacheKey, exec);
  }

  return exec;
}

export const apiClient = {
  // ── Auth & Onboarding ──────────────────────────────────────────────────
  verifyToken: (idToken) =>
    request("/auth/verify-token", { method: "POST", body: JSON.stringify({ idToken }), timeoutMs: 36_000 }),

  completeOnboarding: (profileData) =>
    request("/auth/complete-onboarding", { method: "POST", body: JSON.stringify(profileData) }),

  switchActor: (staffIdOrPayload, pin) => {
    const body =
      staffIdOrPayload && typeof staffIdOrPayload === "object"
        ? {
            staffId: staffIdOrPayload.staffId ?? null,
            role: staffIdOrPayload.role,
            pin: staffIdOrPayload.pin ?? pin,
          }
        : { staffId: staffIdOrPayload ?? null, pin };
    return request("/auth/switch-actor", { method: "POST", body: JSON.stringify(body) });
  },

  logout: () =>
    request("/auth/logout", { method: "POST", silent: true }).catch(() => {}),

  getMe: () => request("/auth/me", { silent: true, timeoutMs: 10_000, maxAttempts: 1 }),

  // ── Owner Desk App-Lock (PIN + Biometric) ──────────────────────────────
  getOwnerLockStatus: () => request("/auth/owner-lock", { silent: true, bypassCache: true }),
  setupOwnerLock: (data) => request("/auth/owner-lock/setup", { method: "POST", body: JSON.stringify(data) }),
  verifyOwnerLock: (pin) => request("/auth/owner-lock/verify", { method: "POST", body: JSON.stringify({ pin }) }),
  updateOwnerBiometric: (data) => request("/auth/owner-lock/biometric", { method: "POST", body: JSON.stringify(data) }),

  ping: () => request("/health", { silent: true, bypassCache: true }).catch(() => {}),

  warmUpBackend: () => {
    if (warmUpPromise) return warmUpPromise;
    warmUpPromise = (async () => {
      for (let i = 0; i < 3; i += 1) {
        try {
          const res = await request("/health", { silent: true, bypassCache: true });
          if (res?.success) return true;
        } catch (err) {
          if (err?.status && ![502, 503, 504, 0].includes(err.status)) return false;
        }
        await new Promise((r) => setTimeout(r, 2_000 * (i + 1)));
      }
      return false;
    })().finally(() => {
      warmUpPromise = null;
    });
    return warmUpPromise;
  },

  // ── Customers ──────────────────────────────────────────────────────────
  getCustomers: (_userId, sort) => {
    const params = new URLSearchParams();
    if (sort) params.set("sort", sort);
    return request(`/customers?${params}`);
  },

  createCustomer: (_userId, name, phone, creditLimit) =>
    request("/customers", {
      method: "POST",
      body: JSON.stringify({ name, phone: phone || undefined, creditLimit }),
    }),

  getCustomerById: (id) => request(`/customers/${id}`),

  updateCustomer: (id, data) =>
    request(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  getCustomerDetails: (id) => request(`/customers/${id}/details`),

  mergeCustomers: (sourceCustomerId, targetCustomerId) =>
    request("/customers/merge", {
      method: "POST",
      body: JSON.stringify({ sourceCustomerId, targetCustomerId }),
    }),

  // ── Entries ────────────────────────────────────────────────────────────
  getEntries: (filters = {}) => {
    const query = new URLSearchParams(filters).toString();
    return request(`/entries?${query}`);
  },

  createEntry: (entryData, options = {}) =>
    request("/entries", {
      method: "POST",
      body: JSON.stringify(entryData),
      idempotencyKey: options.idempotencyKey || entryData?.idempotencyKey || null,
    }),

  createEntriesBatch: (entries) =>
    request("/entries/batch", { method: "POST", body: JSON.stringify({ entries }) }),

  updateEntry: (id, data) =>
    request(`/entries/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  updateEntryStatus: (id, status) =>
    request(`/entries/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),

  payEntry: (id, paidAmount, paymentMethod = "cash", idempotencyKey = null) =>
    request(`/entries/${id}/pay`, {
      method: "POST",
      body: JSON.stringify({ paidAmount, paymentMethod, idempotencyKey }),
      idempotencyKey,
    }),

  getReceipt: (id) => request(`/entries/${id}/receipt`),

  deleteEntry: (id) => request(`/entries/${id}`, { method: "DELETE" }),

  getTrashEntries: () => request("/entries/trash"),

  restoreEntry: (id) => request(`/entries/${id}/restore`, { method: "POST" }),

  deleteEntryPermanent: (id) => request(`/entries/${id}/permanent`, { method: "DELETE" }),

  // ── Voice ──────────────────────────────────────────────────────────────
  parseVoice: (text, language) =>
    request("/voice/parse", { method: "POST", body: JSON.stringify({ text, language }), timeoutMs: 12_000 }),

  parseVoiceBatch: (text, language) =>
    request("/voice/parse-batch", { method: "POST", body: JSON.stringify({ text, language }), timeoutMs: 15_000 }),

  // ── Dashboard & Insights ───────────────────────────────────────────────
  getDashboardSummary: () => request("/dashboard/summary"),

  getDashboardInsights: () => request("/dashboard/insights"),

  getGallaClose: (date) =>
    request(`/dashboard/galla-close${date ? `?date=${encodeURIComponent(date)}` : ""}`),

  saveGallaSnapshot: (data) =>
    request("/dashboard/galla-close/snapshot", { method: "POST", body: JSON.stringify(data) }),

  getInsights: () => request("/insights"),

  // ── Reminders ─────────────────────────────────────────────────────────
  sendReminder: (customerId, entryId, tone = "polite", message = null, language = null) =>
    request("/reminders/send", {
      method: "POST",
      body: JSON.stringify({ customerId, entryId, tone, message, language: language || undefined }),
    }),

  getReminders: (filters = {}) => {
    const query = new URLSearchParams(filters).toString();
    return request(`/reminders?${query}`);
  },

  getCustomerReminders: (customerId) =>
    request(`/reminders/customer/${customerId}`),

  deleteReminder: (id) =>
    request(`/reminders/${id}`, { method: "DELETE" }),

  // ── Suppliers (Vyapari Khata) ──────────────────────────────────────────
  getSuppliers: () => request("/suppliers"),
  createSupplier: (data) =>
    request("/suppliers", { method: "POST", body: JSON.stringify(data) }),
  getSupplierDetails: (id) => request(`/suppliers/${id}`),
  updateSupplier: (id, data) =>
    request(`/suppliers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  addSupplierEntry: (id, data) =>
    request(`/suppliers/${id}/entries`, { method: "POST", body: JSON.stringify(data) }),
  deleteSupplier: (id) => request(`/suppliers/${id}`, { method: "DELETE" }),

  // ── Catalog & Stock Rate Book (Barcode / QR & Expiry) ──────────────────
  getCatalog: () => request("/catalog"),
  getCatalogByBarcode: (code) =>
    request(`/catalog/by-barcode/${encodeURIComponent(String(code || "").trim())}`, { silent: true, bypassCache: true }),
  createCatalogItem: (data) =>
    request("/catalog", { method: "POST", body: JSON.stringify(data) }),
  updateCatalogItem: (id, data) =>
    request(`/catalog/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteCatalogItem: (id) => request(`/catalog/${id}`, { method: "DELETE" }),

  // ── Multi-Shop / Branch Switcher ────────────────────────────────────────
  getBranches: (date) =>
    request(`/branches${date ? `?date=${encodeURIComponent(date)}` : ""}`, { bypassCache: true }),
  createBranch: (data) =>
    request("/branches", { method: "POST", body: JSON.stringify(data) }),
  updateBranch: (id, data) =>
    request(`/branches/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteBranch: (id) => request(`/branches/${id}`, { method: "DELETE" }),

  // ── Recurring Passbooks (Milk / Water / Tiffin) ─────────────────────────
  getSubscriptions: () => request("/subscriptions"),
  createSubscription: (data) =>
    request("/subscriptions", { method: "POST", body: JSON.stringify(data) }),
  toggleSubscriptionDay: (id, date, state) =>
    request(`/subscriptions/${id}/toggle-day`, { method: "POST", body: JSON.stringify({ date, state }) }),
  billSubscription: (id) =>
    request(`/subscriptions/${id}/bill`, { method: "POST" }),
  deleteSubscription: (id) => request(`/subscriptions/${id}`, { method: "DELETE" }),

  // ── Installments / EMI & Live Passbook ──────────────────────────────────
  getInstallments: (customerId) => request(`/customers/${customerId}/installments`),
  createInstallmentPlan: (customerId, data) =>
    request(`/customers/${customerId}/installments`, { method: "POST", body: JSON.stringify(data) }),
  payInstallmentPart: (customerId, planId, partIndex, paymentMode = "cash") =>
    request(`/customers/${customerId}/installments/${planId}/pay-part`, {
      method: "POST",
      body: JSON.stringify({ partIndex, paymentMode }),
    }),
  getPublicPassbook: (token) => request(`/passbook/${encodeURIComponent(token)}`),

  // ── Staff / Munim Mode ──────────────────────────────────────────────────
  getStaff: () => request("/staff"),
  createStaff: (data) =>
    request("/staff", { method: "POST", body: JSON.stringify(data) }),
  deleteStaff: (id) => request(`/staff/${id}`, { method: "DELETE" }),

  // ── Shop Report, Srutik AI & Evening Report ─────────────────────────────
  getMLOverview: () => request("/ml/overview"),
  askSrutikAI: (query, language, parsedVoice = null) =>
    request("/ai/chat", {
      method: "POST",
      body: JSON.stringify(parsedVoice ? { query, language, parsedVoice } : { query, language }),
      timeoutMs: 18_000,
    }),
  askSrutikSLM: (query, language, parsedVoice = null) =>
    request("/ai/chat", {
      method: "POST",
      body: JSON.stringify(parsedVoice ? { query, language, parsedVoice } : { query, language }),
      timeoutMs: 18_000,
    }),
  getEodDigest: (date) =>
    request(`/reports/eod-digest${date ? `?date=${encodeURIComponent(date)}` : ""}`),

  // ── Multimodal Multilingual Bill Photo Scanner (OCR + Math Check) ───────
  scanBill: (payload) =>
    request("/bills/scan", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 32_000,
      maxAttempts: 1,
    }),
};
