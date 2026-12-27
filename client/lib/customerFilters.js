import { matchesSearchQuery } from "./nameMatcher.js";

/**
 * Classifies a customer account into one of the three Khata balance states:
 * - "given": merchant gave credit and still has balance to collect (pending > 0)
 * - "got": merchant holds advance/payment balance from customer (advanceBalance > 0)
 * - "settled": zero net balance (pending === 0 && advanceBalance === 0)
 */
export function getCustomerAccountStatus(customer) {
  const pending = Number(customer?.pending ?? customer?.totalOwed ?? 0);
  const advance = Number(customer?.advanceBalance ?? 0);
  if (pending > 0) return "given";
  if (advance > 0) return "got";
  return "settled";
}

export function getCustomerAccountCounts(customers = []) {
  const counts = { all: 0, given: 0, got: 0, settled: 0 };
  for (const c of customers) {
    counts.all += 1;
    const status = getCustomerAccountStatus(c);
    counts[status] += 1;
  }
  return counts;
}

export function filterCustomers(customers = [], filter = "all", query = "") {
  return customers.filter((c) => {
    const matchesQ = matchesSearchQuery(c.name, query, c.phone);
    if (!matchesQ) return false;
    if (filter === "all") return true;
    if (filter === "given" || filter === "got" || filter === "settled") {
      return getCustomerAccountStatus(c) === filter;
    }
    if (filter === "overdue") return Number(c.daysOverdue || 0) > 0;
    return c.risk === filter;
  });
}
