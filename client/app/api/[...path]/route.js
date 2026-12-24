import { NextResponse } from "next/server";
import {
  getStore,
  makeId,
  signSessionToken,
  verifySessionToken,
  userPayload,
  seedMerchantData,
  selfHealCustomerBalances,
  calculateRisk,
  populateEntry,
  populateReminder,
  buildWhatsAppLink,
  buildReminderMessage,
  generateReceipt,
  getRelativeTimeString,
  isDuplicateEntry,
  parseVoiceTranscript,
} from "@/lib/mockBackend";

const json = (data, status = 200) => NextResponse.json(data, { status });

function getAuthUser(request) {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const decoded = verifySessionToken(authHeader.slice(7));
  if (!decoded?.id) return null;
  const store = getStore();
  const user = store.users.find((u) => u._id === decoded.id);
  return user || null;
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function handle(request, { params }) {
  const segments = params?.path || [];
  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const store = getStore();

  // ── GET /api/health ────────────────────────────────────────────────────
  if (segments.length === 1 && segments[0] === "health" && method === "GET") {
    return json({ success: true, data: { status: "VoiceKhata API is running (in-memory mode)" } });
  }

  // ── /api/auth/* ────────────────────────────────────────────────────────
  if (segments[0] === "auth") {
    if (segments[1] === "verify-token" && method === "POST") {
      const { idToken } = await readBody(request);
      if (!idToken) return json({ success: false, message: "idToken is required." }, 400);

      let uid = `uid-${idToken.slice(0, 16)}`;
      let email = null;
      let phone = null;
      let name = "Demo Merchant";
      let isDemo = idToken.startsWith("demo-");

      if (isDemo) {
        if (idToken.includes("@")) {
          email = idToken.replace("demo-", "").toLowerCase().trim();
          uid = `demo-uid-${email}`;
        } else {
          phone = idToken.replace("demo-", "+91");
          uid = `demo-uid-${phone}`;
        }
      } else {
        email = "merchant@voicekhata.local";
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
          shopName: isDemo ? "VoiceKhata Demo Store" : null,
          businessType: isDemo ? "Kirana" : null,
          language: "en",
          profilePhoto: null,
          upiId: isDemo ? "demo@upi" : null,
          onboardingIncomplete: !isDemo,
          createdAt: new Date().toISOString(),
        };
        store.users.push(user);
        seedMerchantData(user._id);
      }

      const token = signSessionToken({ id: user._id, firebaseUid: user.firebaseUid });
      return json({ success: true, data: { token, user: userPayload(user), isNewUser } });
    }

    const user = getAuthUser(request);
    if (!user) return json({ success: false, message: "Access denied: invalid or missing token." }, 401);

    if (segments[1] === "me" && method === "GET") {
      return json({ success: true, data: { user: userPayload(user) } });
    }

    if (segments[1] === "complete-onboarding" && method === "POST") {
      const body = await readBody(request);
      if (body.name !== undefined) user.name = body.name ? body.name.trim() : null;
      if (body.shopName !== undefined) user.shopName = body.shopName ? body.shopName.trim() : null;
      if (body.language !== undefined) user.language = body.language;
      if (body.businessType !== undefined) user.businessType = body.businessType;
      if (body.phone !== undefined) user.phone = body.phone ? body.phone.trim() : null;
      if (body.email !== undefined) user.email = body.email ? body.email.trim() : null;
      if (body.profilePhoto !== undefined) user.profilePhoto = body.profilePhoto;
      if (body.upiId !== undefined) user.upiId = body.upiId ? body.upiId.trim() : null;
      if (user.shopName) user.onboardingIncomplete = false;
      seedMerchantData(user._id);
      return json({ success: true, data: { user: userPayload(user) } });
    }
  }

  // ── Auth guard for all remaining routes ────────────────────────────────
  const user = getAuthUser(request);
  if (!user) {
    return json({ success: false, message: "Access denied: no Bearer token provided." }, 401);
  }
  const userId = user._id;
  seedMerchantData(userId);

  // ── /api/voice/parse ───────────────────────────────────────────────────
  if (segments[0] === "voice" && segments[1] === "parse" && method === "POST") {
    const { text } = await readBody(request);
    if (!text || typeof text !== "string" || !text.trim()) {
      return json({ success: false, message: "text is required." }, 400);
    }
    if (text.length > 500) {
      return json({ success: false, message: "text cannot exceed 500 characters." }, 400);
    }
    return json({ success: true, data: parseVoiceTranscript(text.trim()) });
  }

  // ── /api/customers ─────────────────────────────────────────────────────
  if (segments[0] === "customers") {
    // GET /api/customers
    if (segments.length === 1 && method === "GET") {
      const sort = url.searchParams.get("sort");
      let items = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
      for (const c of items) {
        c.totalOwed = selfHealCustomerBalances(c._id);
        calculateRisk(c._id);
      }
      if (sort === "highDue") items.sort((a, b) => b.totalOwed - a.totalOwed);
      else if (sort === "recentActivity") items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      else if (sort === "createdAt") items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      else items.sort((a, b) => a.name.localeCompare(b.name));

      return json({
        success: true,
        data: {
          items,
          pagination: { total: items.length, page: 1, limit: items.length, totalPages: 1 },
        },
      });
    }

    // POST /api/customers
    if (segments.length === 1 && method === "POST") {
      const { name, phone } = await readBody(request);
      if (!name || !name.trim()) return json({ success: false, message: "name is required" }, 400);
      const now = new Date().toISOString();
      const customer = {
        _id: makeId(),
        userId,
        name: name.trim(),
        phone: phone || null,
        totalOwed: 0,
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

    // GET /api/customers/:id/details
    if (segments.length === 3 && segments[2] === "details" && method === "GET") {
      customer.totalOwed = selfHealCustomerBalances(id);
      calculateRisk(id);
      const entries = store.entries
        .filter((e) => e.customerId === id)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const totalTaken = entries.filter((e) => e.type === "credit").reduce((s, e) => s + e.amount, 0);
      const totalPaid = entries.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0);
      return json({
        success: true,
        data: { customer, stats: { totalTaken, totalPaid, avgDelay: 0 }, recentTransactions: entries.slice(0, 10) },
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
      if (body.name !== undefined) customer.name = String(body.name).trim();
      if (body.phone !== undefined) customer.phone = body.phone || null;
      if (body.isActive !== undefined) customer.isActive = Boolean(body.isActive);
      customer.updatedAt = new Date().toISOString();
      return json({ success: true, data: customer });
    }
  }

  // ── /api/entries ───────────────────────────────────────────────────────
  if (segments[0] === "entries") {
    // GET /api/entries/customer/:customerId
    if (segments[1] === "customer" && segments[2] && method === "GET") {
      const customerId = segments[2];
      const entries = store.entries
        .filter((e) => e.userId === userId && e.customerId === customerId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return json({ success: true, data: entries });
    }

    // GET /api/entries
    if (segments.length === 1 && method === "GET") {
      const customerId = url.searchParams.get("customerId");
      const type = url.searchParams.get("type");
      const status = url.searchParams.get("status");
      const page = Number(url.searchParams.get("page") || 1);
      const limit = Number(url.searchParams.get("limit") || 20);
      const sort = url.searchParams.get("sort") || "-createdAt";

      let items = store.entries.filter((e) => e.userId === userId);
      if (customerId) items = items.filter((e) => e.customerId === customerId);
      if (type) items = items.filter((e) => e.type === type);
      if (status) items = items.filter((e) => e.status === status);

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
      const { customerId, customerName, amount, type, status: rawStatus, dueDate, note, voiceTranscript, proofUrl, phone } = body;
      const numAmount = Number(amount);

      if (!amount || isNaN(numAmount) || numAmount <= 0) {
        return json({ success: false, message: "amount must be a positive number (rupees)." }, 400);
      }
      if (!["credit", "payment", "cashbook_in", "cashbook_out"].includes(type)) {
        return json({ success: false, message: "type must be credit, payment, cashbook_in, or cashbook_out." }, 400);
      }

      const now = new Date().toISOString();
      if (type === "cashbook_in" || type === "cashbook_out") {
        const entry = {
          _id: makeId(),
          userId,
          customerId: null,
          amount: numAmount,
          remainingAmount: 0,
          type,
          status: "paid",
          dueDate: dueDate || null,
          note: note || null,
          voiceTranscript: voiceTranscript || null,
          proofUrl: proofUrl || null,
          createdAt: now,
          updatedAt: now,
        };
        store.entries.push(entry);
        return json({ success: true, data: { entry } }, 201);
      }

      if (!customerId && !customerName) {
        return json({ success: false, message: "customerId or customerName is required." }, 400);
      }

      if (customerId && isDuplicateEntry(customerId, numAmount)) {
        return json({ success: false, message: "Duplicate entry detected. Please wait a moment." }, 409);
      }

      let customer = null;
      let isNew = false;
      if (customerId) {
        customer = store.customers.find((c) => c._id === customerId && c.userId === userId);
        if (!customer) return json({ success: false, message: "Customer not found." }, 404);
      } else {
        const target = customerName.trim().toLowerCase();
        customer = store.customers.find((c) => c.userId === userId && c.isActive !== false && c.name.toLowerCase() === target);
        if (!customer) {
          isNew = true;
          customer = {
            _id: makeId(),
            userId,
            name: customerName.trim(),
            phone: phone || null,
            totalOwed: 0,
            riskScore: "low",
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
        customerId: customer._id,
        amount: numAmount,
        remainingAmount: type === "credit" ? numAmount : 0,
        type,
        status: rawStatus || (type === "credit" ? "pending" : "paid"),
        dueDate: dueDate || null,
        note: note || null,
        voiceTranscript: voiceTranscript || null,
        proofUrl: proofUrl || null,
        createdAt: now,
        updatedAt: now,
      };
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

    // DELETE /api/entries/:id
    if (segments.length === 2 && method === "DELETE") {
      const idx = store.entries.findIndex((e) => e._id === id);
      const custId = entry.customerId;
      store.entries.splice(idx, 1);
      if (custId) {
        selfHealCustomerBalances(custId);
        calculateRisk(custId);
      }
      return json({ success: true, message: "Transaction cancelled successfully." });
    }

    // PATCH /api/entries/:id/status
    if (segments[2] === "status" && method === "PATCH") {
      const { status } = await readBody(request);
      if (!["pending", "paid", "overdue", "disputed", "partial"].includes(status)) {
        return json({ success: false, message: "Invalid status value." }, 400);
      }
      entry.status = status;
      entry.updatedAt = new Date().toISOString();
      if (entry.customerId) calculateRisk(entry.customerId);
      return json({ success: true, data: populateEntry(entry) });
    }

    // POST /api/entries/:id/pay
    if (segments[2] === "pay" && method === "POST") {
      const { paidAmount, paymentMethod = "cash" } = await readBody(request);
      const numPaid = parseFloat(paidAmount);
      if (isNaN(numPaid) || numPaid <= 0) {
        return json({ success: false, message: "paidAmount must be a positive number." }, 400);
      }
      const now = new Date().toISOString();
      const paymentEntry = {
        _id: makeId(),
        userId,
        customerId: entry.customerId,
        linkedEntryId: entry._id,
        amount: numPaid,
        remainingAmount: 0,
        type: "payment",
        status: "paid",
        dueDate: null,
        note: `Payment via ${paymentMethod}`,
        createdAt: now,
        updatedAt: now,
      };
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
    const customers = store.customers.filter((c) => c.userId === userId && c.isActive !== false);
    const entries = store.entries.filter((e) => e.userId === userId);
    for (const c of customers) {
      c.totalOwed = selfHealCustomerBalances(c._id);
      calculateRisk(c._id);
    }

    const totalPending = parseFloat(customers.reduce((s, c) => s + (c.totalOwed || 0), 0).toFixed(2));
    const credits = entries.filter((e) => e.type === "credit");
    const totalIssued = credits.reduce((s, e) => s + e.amount, 0);
    const totalRemaining = credits.reduce((s, e) => s + (e.remainingAmount ?? e.amount), 0);
    const totalCollected = parseFloat(Math.max(0, totalIssued - totalRemaining).toFixed(2));
    const collectionRate = totalIssued > 0 ? Math.round((totalCollected / totalIssued) * 100) : 0;
    const highRiskCount = customers.filter((c) => c.riskScore === "high").length;
    const overdueCustomerIds = new Set(entries.filter((e) => e.status === "overdue" && e.customerId).map((e) => e.customerId));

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
            amount: e.amount,
            time: getRelativeTimeString(e.createdAt),
            note: e.note || (e.type === "credit" ? "Udhaar entry" : "Payment received"),
          };
        });

      return json({
        success: true,
        data: {
          totalPending,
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
      const oldestOverdue = entries
        .filter((e) => e.status === "overdue" && e.customerId)
        .sort((a, b) => new Date(a.dueDate || a.createdAt) - new Date(b.dueDate || b.createdAt))[0];

      const aiInsights = [
        `Collection rate is ${collectionRate}% of total credit issued.`,
        "Send payment reminders on Tuesday mornings — merchants see 34% better response rates.",
        "Top 3 customers typically account for 60%+ of your outstanding balance.",
      ];
      if (oldestOverdue) {
        const cust = store.customers.find((c) => c._id === oldestOverdue.customerId);
        const days = Math.max(1, Math.round((Date.now() - new Date(oldestOverdue.dueDate || oldestOverdue.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
        aiInsights.unshift(`${cust?.name || "A customer"} has been overdue for ${days} day${days !== 1 ? "s" : ""}. Follow up today.`);
      } else {
        aiInsights.unshift("All customers are current — outstanding risk is low. Great work!");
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
      const paymentsTotal = entries.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0);
      return json({
        success: true,
        data: {
          todayCollection: paymentsTotal,
          weeklyCollection: paymentsTotal,
          monthlyCollection: paymentsTotal,
          pendingAmount: totalPending,
          collectionRate,
        },
      });
    }
  }

  // ── /api/insights ──────────────────────────────────────────────────────
  if (segments[0] === "insights" && method === "GET") {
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
    return json({
      success: true,
      data: { topRiskCustomers, totalOutstanding, avgPaymentDelay: 8 },
    });
  }

  // ── /api/reminders ─────────────────────────────────────────────────────
  if (segments[0] === "reminders") {
    const myCustomerIds = new Set(
      store.customers.filter((c) => c.userId === userId).map((c) => c._id)
    );

    if (segments[1] === "send" && method === "POST") {
      const { customerId, entryId, tone = "friendly", message } = await readBody(request);
      const customer = store.customers.find((c) => c._id === customerId && c.userId === userId);
      if (!customer) return json({ success: false, message: "Customer not found or access denied." }, 404);
      const entry = entryId ? store.entries.find((e) => e._id === entryId) : null;
      const finalMessage =
        message ||
        buildReminderMessage(
          user.language || "en",
          customer.name,
          entry ? entry.remainingAmount ?? entry.amount : customer.totalOwed,
          user.shopName || "VoiceKhata"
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

  return json({ success: false, message: "Route not found" }, 404);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
