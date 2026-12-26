# Srutik

**Voice-first digital ledger (Khata), Udhaar, Supplier, and Cashbook app for Indian small merchants.**

Supports **12 Indian languages**: English (`en`), Hindi (`hi`), Marathi (`mr`), Gujarati (`gu`), Bengali (`bn`), Telugu (`te`), Tamil (`ta`), Kannada (`kn`), Punjabi (`pa`), Malayalam (`ml`), Bhojpuri (`bho`), and Odia (`or`).

---

## Architecture

Srutik uses a **single canonical Express + MongoDB backend** (`server/`) and a **Next.js App Router frontend** (`client/`).

- **`client/`**: Next.js 14 frontend, responsive across mobile, tablet, and desktop.
  - `client/app/api/[...path]/route.js` proxies `/api/*` requests directly to `BACKEND_API_URL` in production. If `BACKEND_API_URL` is unset in production (and `DEMO_MODE !== "true"`), it fails closed with `503 Service Unavailable`.
  - `client/lib/i18n.js` provides the canonical 12-language dictionary with strict key parity.
  - `client/lib/istDate.js`, `phone.js`, `money.js` share IST business date, Indian phone normalization, and integer paise conventions.
  - `client/lib/mlEngine.js` performs honest sample-gated statistics (`status: "insufficient_data"` instead of fabricated floors/probabilities).
- **`server/`**: Express + Mongoose + Firebase Admin API.
  - Stores monetary values in integer paise (`amountPaise`) with deterministic FIFO payment allocation and explicit overpayment `advancePaise`.
  - Uses `Asia/Kolkata` (`IST`) for business dates, daily cash drawer (`GallaClose`), and voice date resolution.
  - Enforces strict tenant isolation (`req.user.id`), server-derived `status`, idempotency keys, soft deletes, owner-only destructive actions, and `AuditLog` entries.
  - Uses `scrypt` + `timingSafeEqual` for PIN/secret hashing, `pb_` high-entropy expiring passbook tokens, and masked phone numbers on public passbooks.
  - Multi-tier truthful voice parsing: deterministic fast path (when high-confidence) → Gemini (`GEMINI_API_KEY`) → parallel `Promise.any` across configured fallbacks (Groq `GROQ_API_KEY`, OpenRouter `OPENROUTER_API_KEY`, Mistral `MISTRAL_API_KEY`) → deterministic rule-based parser (never invents amounts; returns `amount: null, needsClarification: true` when unparsed, and flags multi-clause single-entry input).

---

## Local Setup

### Prerequisites
- Node.js `>= 20` (tested on `v22`)
- MongoDB Atlas or local MongoDB 6+ (for `server/`)
- Firebase project (Authentication + Admin credentials for production token verification)

### 1. Configure Environment
Copy `.env.example` to `.env` in `server/` and `.env.local` in `client/` and fill in required values:

- **Backend (`server/.env`)**: `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `PORT=5000`, `FIREBASE_*`, and optional `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENROUTER_API_KEY` / `MISTRAL_API_KEY`.
- **Frontend (`client/.env.local`)**: `NEXT_PUBLIC_API_URL=/api`, `BACKEND_API_URL=http://localhost:5000`, `NEXT_PUBLIC_FIREBASE_*`.
- **Local Development Demo Mode** (only when `NODE_ENV !== "production"`): set `DEMO_MODE=true` and `NEXT_PUBLIC_DEMO_MODE=true`.

### 2. Install Dependencies
```bash
npm ci --workspaces=false
npm --prefix server ci
npm --prefix client ci
```

### 3. Run Locally
```bash
# Terminal 1 — Canonical backend
cd server && npm run dev

# Terminal 2 — Next.js frontend
cd client && npm run dev
```

### 4. Run Tests & Build
```bash
node --test tests/run-tests.mjs
npm --prefix client run build
```

---

## Migration & Rollback Notes

1. **Backfill `amountPaise`**: Existing `Entry` / `Customer` documents with rupee floats remain readable via `rupeesToPaise(doc.amount)`. When backfilling in MongoDB, run inside a backup-verified script converting `amount * 100` rounded to integer `amountPaise`, then re-run FIFO reconciliation per customer.
2. **Passbook Token Rollout**: Legacy short tokens should be rotated to `pb_<base64url>` tokens with `passbookExpiresAt` set via `PASSBOOK_EXPIRY_DAYS` (default `30`).
3. **Staff PINs**: Any legacy plaintext `pin` fields are ignored in favor of `pinHash` (`scrypt$<salt>$<hash>`). Owners must re-assign PINs for staff accounts using the owner-only staff endpoint.
4. **Rollback**: Keep MongoDB snapshot backups before deploying schema backfills. All schema additions (`amountPaise`, `advanceBalance`, `deletedAt`, `receiptId`, `passbookExpiresAt`) are additive and backward-compatible with read rollback.

---

## API Health Check

`GET /api/health` returns `200` only when MongoDB `readyState === 1`; otherwise it returns `503` with `database: "disconnected"`.
